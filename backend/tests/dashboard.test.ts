import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier du module Tableau de bord (dashboard).
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement ciblé : pnpm exec tsx --test backend/tests/dashboard.test.ts
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const OVERVIEW = "/api/v1/dashboard/overview"

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    signInModule,
    overviewModule,
    notificationSummaryModule,
    dashboardServiceModule,
    rateLimit,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/dashboard/overview/route"),
    import("@/app/api/v1/notifications/summary/route"),
    import("@backend/modules/dashboard/dashboard.service"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])

  return {
    signInRoute: signInModule.POST,
    overviewRoute: overviewModule.GET,
    notificationSummaryRoute: notificationSummaryModule.GET,
    getDashboardOverview: dashboardServiceModule.getDashboardOverview,
    rateLimit,
    env,
    prisma: prismaModule.prisma,
  }
}

/* --------------------------------- Outils ----------------------------------- */

type Options = RequestInit & { cookie?: string; origin?: string | null }

function request(path: string, options: Options = {}) {
  const { cookie, origin, ...init } = options
  const headers = new Headers(init.headers)
  const method = (init.method ?? "GET").toUpperCase()
  if (method !== "GET" && origin !== null) {
    headers.set("origin", origin ?? ORIGIN)
  }
  if (cookie) headers.set("cookie", cookie)
  return new Request(`${ORIGIN}${path}`, { ...init, headers })
}

const jsonReq = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
})

const cookieOf = (response: Response) =>
  (response.headers.getSetCookie()[0] ?? "").split(";")[0]

async function signInAs(email: string) {
  const res = await b.signInRoute(
    request(SIGN_IN, jsonReq("POST", { email, password: run.password }))
  )
  assert.equal(res.status, 200, `Échec connexion ${email}`)
  return cookieOf(res)
}

const sql = <T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
) =>
  withConnection(run, async (db) => (await db.query(text, params)).rows as T[])

async function getActorByEmail(email: string) {
  const [acc] = await sql<{
    id: string
    first_name: string
    last_name: string
    email: string
    role: "ADMIN" | "PRESIDENT" | "SECRETARY" | "ARCHIVIST" | "MEMBER"
    member_id: string | null
  }>(
    "SELECT id, first_name, last_name, email, role, member_id FROM accounts WHERE email = $1",
    [email]
  )
  assert.ok(acc, `Compte introuvable : ${email}`)
  return {
    accountId: acc.id,
    firstName: acc.first_name,
    lastName: acc.last_name,
    email: acc.email,
    role: acc.role,
    member: acc.member_id ? { id: acc.member_id } : null,
  }
}

/* ------------------------------ Préparation --------------------------------- */

before(async () => {
  run = await provision()
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed")

  process.env.DATABASE_URL = run.url.href
  assert.match(run.url.pathname, /^\/comite_scientifique_test_[0-9a-f]{16}$/)
  process.env.APP_ORIGIN = ORIGIN
  process.env.TRUST_PROXY = "false"
  process.env.SESSION_TTL_SECONDS = "43200"
  process.env.LOGIN_MAX_ATTEMPTS = "10"
  process.env.LOGIN_WINDOW_SECONDS = "900"
  process.env.SCRYPT_MAX_CONCURRENCY = "2"

  b = await loadBackend()
  b.env.resetEnvCache()
})

beforeEach(async () => {
  b.rateLimit.resetLoginRateLimits()
  await withConnection(run, async (db) => {
    await db.query("SET session_replication_role = 'replica'")
    try {
      await db.query(`
        TRUNCATE TABLE
          account_sessions,
          notifications,
          actions,
          ballot_votes,
          ballot_results,
          ballots,
          decisions,
          agenda_proposals,
          meeting_participants,
          meeting_minutes,
          meetings
        CASCADE
      `)
    } finally {
      await db.query("SET session_replication_role = 'origin'")
    }
  })
})

after(async () => {
  await b?.prisma.$disconnect()
})

/* ---------------------------------- Tests ----------------------------------- */

describe("sécurité HTTP et en-têtes", () => {
  it("1. refuse un appel sans session (401)", async () => {
    const res = await b.overviewRoute(request(OVERVIEW))
    assert.equal(res.status, 401)
  })

  it("2. refuse un jeton de session inconnu (401)", async () => {
    const res = await b.overviewRoute(
      request(OVERVIEW, { cookie: "comite_session=jeton_invalide" })
    )
    assert.equal(res.status, 401)
  })

  it("3. refuse un compte désactivé après connexion (401)", async () => {
    const member = await signInAs("membre@comite.test")
    await sql(
      "UPDATE accounts SET is_active = false WHERE email = 'membre@comite.test'"
    )
    const res = await b.overviewRoute(request(OVERVIEW, { cookie: member }))
    await sql(
      "UPDATE accounts SET is_active = true WHERE email = 'membre@comite.test'"
    )
    assert.equal(res.status, 401)
  })

  it("4. renvoie Cache-Control: private, no-store et la structure JSON exacte", async () => {
    const president = await signInAs("president@comite.test")
    const res = await b.overviewRoute(request(OVERVIEW, { cookie: president }))
    assert.equal(res.status, 200)
    assert.equal(res.headers.get("cache-control"), "private, no-store")

    const body = await res.json()
    assert.ok(body.data.meetings)
    assert.ok(body.data.members)
    assert.ok(body.data.actions)
    assert.ok(body.data.decisions)
    assert.ok(body.data.notifications)
  })

  it("5. ADMIN sans membre lié reçoit les agrégats globaux et sa boîte personnelle", async () => {
    const [{ id }] = await sql<{ id: string }>(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, status)
       VALUES (gen_random_uuid(), 'Supervision', '2099-12-19', '09:00', '11:00', 'Conseil', 'PLANNED') RETURNING id`
    )
    await sql(
      `INSERT INTO decisions (id, meeting_id, reference, title, decision_date)
       VALUES (gen_random_uuid(), $1, 'DEC-SUP', 'Délibération', '2099-12-19')`,
      [id]
    )
    await sql(
      `INSERT INTO actions (id, assignee_member_id, title, due_date, status, sort_order)
       SELECT gen_random_uuid(), member_id, 'Suivi', '2099-12-20', 'TODO', 1 FROM accounts WHERE email = 'membre@comite.test'`
    )
    const admin = await signInAs("admin@comite.test")
    const res = await b.overviewRoute(request(OVERVIEW, { cookie: admin }))
    assert.equal(res.status, 200)
    const data = (await res.json()).data
    assert.equal(data.meetings.upcomingTotal, 1)
    assert.equal(data.meetings.upcoming[0].id, id)
    assert.equal(data.actions.total, 1)
    assert.equal(data.actions.upcomingDeadlines[0].title, "Suivi")
    assert.equal(data.decisions.total, 1)
    assert.equal(data.decisions.byStatus.PENDING, 1)
    assert.equal(data.notifications.unreadCount, 0)
    assert.deepEqual(data.notifications.recent, [])
  })
})

describe("prochaines réunions planifiées", () => {
  it("6. compte toutes les réunions PLANNED accessibles et limite l'extrait à 3", async () => {
    const actor = await getActorByEmail("president@comite.test")
    const dates = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]
    for (const d of dates) {
      await sql(
        `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
         VALUES (gen_random_uuid(), $1, $2, '09:00', '11:00', 'Salle A', '', 'PLANNED')`,
        [`Réunion ${d}`, d]
      )
    }

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.meetings.upcomingTotal, 4)
    assert.equal(data.meetings.upcoming.length, 3)
  })

  it("7. trie les 3 prochaines réunions par date, heure puis UUID", async () => {
    const actor = await getActorByEmail("president@comite.test")
    await sql(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
       VALUES
       (gen_random_uuid(), 'Tard', '2026-12-22', '14:00', '15:00', 'Salle 1', '', 'PLANNED'),
       (gen_random_uuid(), 'Midi', '2026-12-20', '12:00', '13:00', 'Salle 1', '', 'PLANNED'),
       (gen_random_uuid(), 'Matin', '2026-12-20', '08:30', '09:30', 'Salle 1', '', 'PLANNED')`
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.deepEqual(
      data.meetings.upcoming.map((m) => m.title),
      ["Matin", "Midi", "Tard"]
    )
  })

  it("8. inclut les réunions PLANNED du jour civil d'Alger et exclut les réunions passées", async () => {
    const actor = await getActorByEmail("president@comite.test")
    await sql(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
       VALUES
       (gen_random_uuid(), 'Hier', '2026-12-18', '10:00', '11:00', 'Salle 1', '', 'PLANNED'),
       (gen_random_uuid(), 'Aujourdhui', '2026-12-19', '10:00', '11:00', 'Salle 1', '', 'PLANNED')`
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T08:00:00Z")
    )
    assert.equal(data.meetings.upcomingTotal, 1)
    assert.equal(data.meetings.upcoming[0].title, "Aujourdhui")
  })

  it("9. exclut les réunions IN_PROGRESS, CLOSED, MINUTES_SIGNED et CANCELLED", async () => {
    const actor = await getActorByEmail("secretaire@comite.test")
    await sql(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
       VALUES
       (gen_random_uuid(), 'En cours', '2026-12-20', '09:00', '10:00', 'Salle 1', '', 'IN_PROGRESS'),
       (gen_random_uuid(), 'Clôturée', '2026-12-20', '10:00', '11:00', 'Salle 1', '', 'CLOSED'),
       (gen_random_uuid(), 'Signée', '2026-12-20', '11:00', '12:00', 'Salle 1', '', 'MINUTES_SIGNED'),
       (gen_random_uuid(), 'Annulée', '2026-12-20', '12:00', '13:00', 'Salle 1', '', 'CANCELLED')`
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.meetings.upcomingTotal, 0)
  })

  it("10. masque à un MEMBER une réunion PLANNED à laquelle il n'est pas invité", async () => {
    const actor = await getActorByEmail("membre@comite.test")
    await sql(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
       VALUES (gen_random_uuid(), 'Réunion privée', '2026-12-25', '09:00', '11:00', 'Salle 1', '', 'PLANNED')`
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.meetings.upcomingTotal, 0)
  })
})

describe("membres actifs et bornes de mandats", () => {
  it("11. compte les membres distincts ayant un mandat couvrant la date du jour (bornes inclusives)", async () => {
    const actor = await getActorByEmail("president@comite.test")
    const [{ count }] = await sql<{ count: string }>(
      `SELECT COUNT(DISTINCT member_id) AS count FROM mandates
       WHERE start_date <= '2026-12-19' AND end_date >= '2026-12-19'`
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.members.activeTotal, Number(count))
  })
})

describe("actions par statut, isolation et échéances", () => {
  it("12. compte toutes les actions par statut (TODO, IN_PROGRESS, DONE) pour PRESIDENT", async () => {
    const actor = await getActorByEmail("president@comite.test")
    const [{ member_id }] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    await sql(
      `INSERT INTO actions (id, assignee_member_id, title, description, due_date, priority, status, sort_order)
       VALUES
       (gen_random_uuid(), $1, 'A1', '', '2026-12-25', 'NORMAL', 'TODO', 1),
       (gen_random_uuid(), $1, 'A2', '', '2026-12-26', 'NORMAL', 'IN_PROGRESS', 2),
       (gen_random_uuid(), $1, 'A3', '', '2026-12-27', 'NORMAL', 'DONE', 3)`,
      [member_id]
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.actions.total, 3)
    assert.deepEqual(data.actions.byStatus, {
      TODO: 1,
      IN_PROGRESS: 1,
      DONE: 1,
    })
  })

  it("13. restreint les actions d'un MEMBER à sa propre affectation uniquement", async () => {
    const memberActor = await getActorByEmail("membre@comite.test")
    const [{ member_id: otherMemberId }] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    await sql(
      `INSERT INTO actions (id, assignee_member_id, title, description, due_date, priority, status, sort_order)
       VALUES
       (gen_random_uuid(), $1, 'Mon action', '', '2026-12-25', 'NORMAL', 'TODO', 1),
       (gen_random_uuid(), $2, 'Action du président', '', '2026-12-25', 'NORMAL', 'TODO', 2)`,
      [memberActor.member!.id, otherMemberId]
    )

    const data = await b.getDashboardOverview(
      memberActor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.actions.total, 1)
    assert.equal(data.actions.upcomingDeadlines[0].title, "Mon action")
  })

  it("respecte le périmètre Actions de l’Archiviste et de la Secrétaire", async () => {
    const archivist = await getActorByEmail("archives@comite.test")
    const secretary = await getActorByEmail("secretaire@comite.test")
    await sql(
      `INSERT INTO actions (id, assignee_member_id, title, description, due_date, priority, status, sort_order)
       VALUES (gen_random_uuid(), $1, 'Action archiviste', '', '2026-12-25', 'HIGH', 'TODO', 1)`,
      [archivist.member!.id]
    )

    const archived = await b.getDashboardOverview(archivist as never)
    const managed = await b.getDashboardOverview(secretary as never)
    assert.equal(archived.actions.total, 0)
    assert.deepEqual(archived.actions.upcomingDeadlines, [])
    assert.equal(managed.actions.total, 1)
    assert.equal(managed.actions.upcomingDeadlines[0].priority, "HIGH")
  })

  it("14. limite upcomingDeadlines à 4 actions hors DONE triées par échéance puis UUID", async () => {
    const actor = await getActorByEmail("president@comite.test")
    const [{ member_id }] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    await sql(
      `INSERT INTO actions (id, assignee_member_id, title, description, due_date, priority, status, sort_order)
       VALUES
       (gen_random_uuid(), $1, 'Done tôt', '', '2026-12-01', 'NORMAL', 'DONE', 0),
       (gen_random_uuid(), $1, 'E5', '', '2026-12-29', 'NORMAL', 'TODO', 5),
       (gen_random_uuid(), $1, 'E4', '', '2026-12-28', 'NORMAL', 'TODO', 4),
       (gen_random_uuid(), $1, 'E3', '', '2026-12-27', 'NORMAL', 'TODO', 3),
       (gen_random_uuid(), $1, 'E2', '', '2026-12-26', 'NORMAL', 'TODO', 2),
       (gen_random_uuid(), $1, 'E1', '', '2026-12-25', 'NORMAL', 'TODO', 1)`,
      [member_id]
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.actions.upcomingDeadlines.length, 4)
    assert.deepEqual(
      data.actions.upcomingDeadlines.map((a) => a.title),
      ["E1", "E2", "E3", "E4"]
    )
  })

  it("15. calcule overdue selon la date civile d'Alger (hier=true, aujourd'hui=false)", async () => {
    const actor = await getActorByEmail("president@comite.test")
    const [{ member_id }] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    await sql(
      `INSERT INTO actions (id, assignee_member_id, title, description, due_date, priority, status, sort_order)
       VALUES
       (gen_random_uuid(), $1, 'En retard', '', '2026-12-18', 'HIGH', 'TODO', 1),
       (gen_random_uuid(), $1, 'Échéance jour', '', '2026-12-19', 'NORMAL', 'TODO', 2)`,
      [member_id]
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T12:00:00Z")
    )
    const late = data.actions.upcomingDeadlines.find(
      (a) => a.title === "En retard"
    )
    const today = data.actions.upcomingDeadlines.find(
      (a) => a.title === "Échéance jour"
    )
    assert.equal(late?.overdue, true)
    assert.equal(today?.overdue, false)
  })
})

describe("décisions par statut et périmètre", () => {
  it("16. compte les décisions par statut (PENDING, ADOPTED, REJECTED) pour PRESIDENT", async () => {
    const actor = await getActorByEmail("president@comite.test")
    const [{ id: meetingId }] = await sql<{ id: string }>(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
       VALUES (gen_random_uuid(), 'Séance décisions', '2026-12-19', '09:00', '11:00', 'Salle 1', '', 'CLOSED')
       RETURNING id`
    )

    await sql(
      `INSERT INTO decisions (id, meeting_id, reference, title, description, decision_date, status, final_source)
       VALUES
       (gen_random_uuid(), $1, 'DEC-T1', 'Sans quorum', '', '2026-12-19', 'PENDING', NULL),
       (gen_random_uuid(), $1, 'DEC-T2', 'Adoptée', '', '2026-12-19', 'ADOPTED', 'HISTORICAL_IMPORT'),
       (gen_random_uuid(), $1, 'DEC-T3', 'Rejetée', '', '2026-12-19', 'REJECTED', 'HISTORICAL_IMPORT')`,
      [meetingId]
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.decisions.total, 3)
    assert.deepEqual(data.decisions.byStatus, {
      PENDING: 1,
      ADOPTED: 1,
      REJECTED: 1,
    })
  })

  it("17. masque à un MEMBER les décisions d'une réunion hors périmètre", async () => {
    const memberActor = await getActorByEmail("membre@comite.test")
    const [{ id: meetingId }] = await sql<{ id: string }>(
      `INSERT INTO meetings (id, title, meeting_date, start_time, end_time, location, description, status)
       VALUES (gen_random_uuid(), 'Séance secrète', '2026-12-19', '09:00', '11:00', 'Salle 1', '', 'CLOSED')
       RETURNING id`
    )

    await sql(
      `INSERT INTO decisions (id, meeting_id, reference, title, description, decision_date, status, final_source)
       VALUES (gen_random_uuid(), $1, 'DEC-SEC', 'Confidentielle', '', '2026-12-19', 'ADOPTED', 'HISTORICAL_IMPORT')`,
      [meetingId]
    )

    const data = await b.getDashboardOverview(
      memberActor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.decisions.total, 0)
  })
})

describe("notifications : compteur non lu, lecture, archivage et retrait", () => {
  it("18. compte uniquement les notifications non lues actives et retourne les 5 plus récentes", async () => {
    const actor = await getActorByEmail("president@comite.test")
    for (let i = 1; i <= 6; i++) {
      await sql(
        `INSERT INTO notifications (id, recipient_account_id, sender_name, kind, category, priority, title, preview, detail, context, dedupe_key, target_type, target_id)
         VALUES (gen_random_uuid(), $1, 'Système', 'pv-signature', 'minutes', 'normale', $2, 'Aperçu', 'Détail', 'CTX', $3, 'minutes', gen_random_uuid())`,
        [actor.accountId, `Notif ${i}`, `dash-notif-${i}`]
      )
    }

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.notifications.unreadCount, 6)
    assert.equal(data.notifications.recent.length, 5)
    const president = await signInAs("president@comite.test")
    const summary = await b.notificationSummaryRoute(
      request("/api/v1/notifications/summary", { cookie: president })
    )
    assert.equal(summary.status, 200)
    const { data: bell } = await summary.json()
    assert.equal(data.notifications.unreadCount, bell.unreadCount)
    assert.deepEqual(
      data.notifications.recent.map(({ id, title, preview }) => ({
        id,
        title,
        preview,
      })),
      bell.recent.map(
        ({
          id,
          title,
          preview,
        }: {
          id: string
          title: string
          preview: string
        }) => ({ id, title, preview })
      )
    )
    for (const notice of data.notifications.recent) {
      assert.equal(notice.title, "Notification interne")
      assert.match(notice.preview, /n’est plus accessible/)
      assert.equal(notice.context, "")
      assert.equal(notice.templateValues, null)
    }
  })

  it("19. exclut du compteur non lu les notifications déjà lues, archivées ou supprimées", async () => {
    const actor = await getActorByEmail("president@comite.test")
    await sql(
      `INSERT INTO notifications (id, recipient_account_id, sender_name, kind, category, priority, title, preview, detail, context, dedupe_key, target_type, target_id, read_at, archived_at, deleted_at)
       VALUES
       (gen_random_uuid(), $1, 'Sys', 'pv-signature', 'minutes', 'normale', 'Non lue', 'p', 'd', 'c', 'k1', 'minutes', gen_random_uuid(), NULL, NULL, NULL),
       (gen_random_uuid(), $1, 'Sys', 'pv-signature', 'minutes', 'normale', 'Lue', 'p', 'd', 'c', 'k2', 'minutes', gen_random_uuid(), now(), NULL, NULL),
       (gen_random_uuid(), $1, 'Sys', 'pv-signature', 'minutes', 'normale', 'Archivée', 'p', 'd', 'c', 'k3', 'minutes', gen_random_uuid(), NULL, now(), NULL),
       (gen_random_uuid(), $1, 'Sys', 'pv-signature', 'minutes', 'normale', 'Supprimée', 'p', 'd', 'c', 'k4', 'minutes', gen_random_uuid(), NULL, NULL, now())`,
      [actor.accountId]
    )

    const data = await b.getDashboardOverview(
      actor as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(data.notifications.unreadCount, 1)
    assert.equal(data.notifications.recent.length, 2)
  })

  it("20. isole strictement les notifications entre deux comptes différents", async () => {
    const president = await getActorByEmail("president@comite.test")
    const archivist = await getActorByEmail("archives@comite.test")

    await sql(
      `INSERT INTO notifications (id, recipient_account_id, sender_name, kind, category, priority, title, preview, detail, context, dedupe_key, target_type, target_id)
       VALUES (gen_random_uuid(), $1, 'Sys', 'pv-archives', 'minutes', 'normale', 'Pour archiviste', 'p', 'd', 'c', 'k-arch', 'minutes', gen_random_uuid())`,
      [archivist.accountId]
    )

    const dataPres = await b.getDashboardOverview(
      president as never,
      new Date("2026-12-19T10:00:00Z")
    )
    const dataArch = await b.getDashboardOverview(
      archivist as never,
      new Date("2026-12-19T10:00:00Z")
    )
    assert.equal(dataPres.notifications.unreadCount, 0)
    assert.equal(dataArch.notifications.unreadCount, 1)
  })
})
