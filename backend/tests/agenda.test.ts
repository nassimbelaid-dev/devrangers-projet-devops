import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier du module agenda
 * (visibilité par rôle, propositions, édition, revue présidentielle,
 * ordre officiel, réordonnancement, retrait, verrouillage et concurrence).
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement : pnpm test:backend
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const MEETINGS = "/api/v1/meetings"
const PROPOSALS = "/api/v1/agenda-proposals"

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    signInModule,
    meetingsModule,
    meetingIdModule,
    meetingStartModule,
    meetingCancelModule,
    officialAgendaModule,
    agendaOrderModule,
    meetingProposalsModule,
    proposalsModule,
    proposalIdModule,
    reviewProposalModule,
    agendaInboxModule,
    rateLimit,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/meetings/route"),
    import("@/app/api/v1/meetings/[id]/route"),
    import("@/app/api/v1/meetings/[id]/start/route"),
    import("@/app/api/v1/meetings/[id]/cancel/route"),
    import("@/app/api/v1/meetings/[id]/agenda/route"),
    import("@/app/api/v1/meetings/[id]/agenda/order/route"),
    import("@/app/api/v1/meetings/[id]/agenda-proposals/route"),
    import("@/app/api/v1/agenda-proposals/route"),
    import("@/app/api/v1/agenda-proposals/[id]/route"),
    import("@/app/api/v1/agenda-proposals/[id]/review/route"),
    import("@/app/api/v1/agenda-proposals/inbox/route"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])

  return {
    signInRoute: signInModule.POST,
    createMeetingRoute: meetingsModule.POST,
    getMeetingRoute: meetingIdModule.GET,
    startMeetingRoute: meetingStartModule.POST,
    cancelMeetingRoute: meetingCancelModule.POST,
    getOfficialAgendaRoute: officialAgendaModule.GET,
    reorderAgendaRoute: agendaOrderModule.PUT,
    createProposalRoute: meetingProposalsModule.POST,
    listProposalsRoute: proposalsModule.GET,
    getProposalRoute: proposalIdModule.GET,
    updateProposalRoute: proposalIdModule.PATCH,
    deleteProposalRoute: proposalIdModule.DELETE,
    reviewProposalRoute: reviewProposalModule.POST,
    agendaInboxRoute: agendaInboxModule.GET,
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

const routeParams = (id: string) => ({ params: Promise.resolve({ id }) })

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
  await sql("DELETE FROM account_sessions")
})

after(async () => {
  await b?.prisma.$disconnect()
})

/* ---------------------------------- Tests ----------------------------------- */

describe("périmètre de visibilité et droits de lecture par rôle", () => {
  it("autorise titulaire et suppléant invités à voir toutes les propositions (y compris rejetées), refuse un non-invité, et limite admin/archiviste aux points approuvés", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )
    const [accTitular] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    // Créer un suppléant invité et un membre non invité
    const [seat] = await sql<{ id: string }>(
      "INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Agenda Vis') RETURNING id"
    )
    const [subMember] = await sql<{ id: string }>(
      `INSERT INTO members (id, full_name, email)
       VALUES (gen_random_uuid(), 'Suppléant Agenda', 'suppleant.agenda@comite.test')
       RETURNING id`
    )
    await sql(
      `INSERT INTO mandates (id, member_id, seat_id, function, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'MEMBER', 'SUBSTITUTE', '2026-01-01', '2028-12-31')`,
      [subMember.id, seat.id]
    )

    const [outsiderMember] = await sql<{ id: string }>(
      `INSERT INTO members (id, full_name, email)
       VALUES (gen_random_uuid(), 'Non Invité Agenda', 'noninvite.agenda@comite.test')
       RETURNING id`
    )
    await sql(
      `INSERT INTO mandates (id, member_id, seat_id, function, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'MEMBER', 'TITULAR', '2026-01-01', '2028-12-31')`,
      [outsiderMember.id, seat.id]
    )

    const [adminAcc] = await sql<{ password_hash: string }>(
      "SELECT password_hash FROM accounts WHERE email = 'admin@comite.test'"
    )
    await sql(
      `INSERT INTO accounts (id, first_name, last_name, email, password_hash, role, is_active, member_id)
       VALUES (gen_random_uuid(), 'Sub', 'Agenda', 'sub.agenda@comite.test', $1, 'MEMBER', true, $2)`,
      [adminAcc.password_hash, subMember.id]
    )
    await sql(
      `INSERT INTO accounts (id, first_name, last_name, email, password_hash, role, is_active, member_id)
       VALUES (gen_random_uuid(), 'Out', 'Agenda', 'out.agenda@comite.test', $1, 'MEMBER', true, $2)`,
      [adminAcc.password_hash, outsiderMember.id]
    )

    // Créer une réunion PLANNED avec secretary, president, titular et substitute
    const meetingRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Réunion Agenda Visibilité",
          meetingDate: "2026-10-12",
          startTime: "09:00",
          endTime: "11:00",
          location: "Salle Conseil",
          memberIds: [
            accSecretary.member_id,
            accPresident.member_id,
            accTitular.member_id,
            subMember.id,
          ],
        }),
        cookie: secretary,
      })
    )
    assert.equal(meetingRes.status, 201)
    const meetingId = (await meetingRes.json()).data.id

    // Créer 3 propositions : une PROPOSED, une APPROVED, une REJECTED
    const propProposedRes = await b.createProposalRoute(
      request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
        ...jsonReq("POST", {
          title: "Point en attente",
          description: "En cours d'examen",
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(propProposedRes.status, 201)
    const propProposedId = (await propProposedRes.json()).data.id

    const propApprovedRes = await b.createProposalRoute(
      request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
        ...jsonReq("POST", { title: "Point validé" }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    const propApprovedId = (await propApprovedRes.json()).data.id
    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${propApprovedId}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(propApprovedId)
    )

    const propRejectedRes = await b.createProposalRoute(
      request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
        ...jsonReq("POST", { title: "Point rejeté" }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    const propRejectedId = (await propRejectedRes.json()).data.id
    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${propRejectedId}/review`, {
        ...jsonReq("POST", {
          decision: "REJECTED",
          reviewNote: "Hors périmètre de la séance",
        }),
        cookie: president,
      }),
      routeParams(propRejectedId)
    )

    const filtered = await b.listProposalsRoute(
      request(`${PROPOSALS}?meetingId=${meetingId}&status=REJECTED&q=Amrane`, {
        cookie: secretary,
      })
    )
    assert.equal(filtered.status, 200)
    const filteredPayload = await filtered.json()
    assert.equal(filteredPayload.page.total, 1)
    assert.equal(filteredPayload.data[0].id, propRejectedId)
    assert.equal(filteredPayload.data[0].withdrawalBlockedByReference, false)
    const repeated = await b.listProposalsRoute(
      request(`${PROPOSALS}?meetingId=${meetingId}&page=1&page=2`, {
        cookie: secretary,
      })
    )
    assert.equal(repeated.status, 400)

    async function inbox(cookie?: string) {
      return b.agendaInboxRoute(
        request(`${PROPOSALS}/inbox`, cookie ? { cookie } : {})
      )
    }
    const [secretaryInbox, presidentInbox] = await Promise.all([
      inbox(secretary),
      inbox(president),
    ])
    assert.equal(secretaryInbox.status, 200)
    assert.equal(presidentInbox.status, 200)
    const secretaryNotices = (await secretaryInbox.json()).data
    const presidentNotices = (await presidentInbox.json()).data
    assert.ok(
      secretaryNotices.some(
        (notice: { targetId: string; detail: string }) =>
          notice.targetId === propRejectedId &&
          notice.detail.includes("Hors périmètre de la séance")
      )
    )
    assert.ok(
      presidentNotices.some(
        (notice: { targetId: string }) => notice.targetId === propProposedId
      )
    )
    assert.ok(
      !secretaryNotices.some(
        (notice: { targetId: string }) => notice.targetId === propProposedId
      )
    )
    assert.equal((await inbox()).status, 401)

    // 1. Titulaire et suppléant invités voient les 3 états (y compris celles d'autrui)
    for (const email of ["membre@comite.test", "sub.agenda@comite.test"]) {
      const cookie = await signInAs(email)
      const listRes = await b.listProposalsRoute(
        request(`${PROPOSALS}?meetingId=${meetingId}`, { cookie })
      )
      assert.equal(listRes.status, 200)
      const payload = await listRes.json()
      assert.equal(
        payload.page.total,
        3,
        `Attendu 3 propositions pour ${email}`
      )
      assert.ok(
        payload.data.every(
          (item: object) => !Object.hasOwn(item, "withdrawalBlockedByReference")
        )
      )

      const rejectedDetailRes = await b.getProposalRoute(
        request(`${PROPOSALS}/${propRejectedId}`, { cookie }),
        routeParams(propRejectedId)
      )
      assert.equal(rejectedDetailRes.status, 200)
    }

    // 2. Non-invité refusé (404 sur liste, ordre officiel et détail)
    const outsiderCookie = await signInAs("out.agenda@comite.test")
    assert.equal(
      (
        await b.listProposalsRoute(
          request(`${PROPOSALS}?meetingId=${meetingId}`, {
            cookie: outsiderCookie,
          })
        )
      ).status,
      404
    )
    assert.equal(
      (
        await b.getOfficialAgendaRoute(
          request(`${MEETINGS}/${meetingId}/agenda`, {
            cookie: outsiderCookie,
          }),
          routeParams(meetingId)
        )
      ).status,
      404
    )
    assert.equal(
      (
        await b.getProposalRoute(
          request(`${PROPOSALS}/${propApprovedId}`, {
            cookie: outsiderCookie,
          }),
          routeParams(propApprovedId)
        )
      ).status,
      404
    )

    // 3. Archiviste : 404 tant que la réunion est PLANNED ; une fois CLOSED, voit uniquement les APPROVED
    const archivistCookie = await signInAs("archives@comite.test")
    assert.equal(
      (
        await b.listProposalsRoute(
          request(`${PROPOSALS}?meetingId=${meetingId}`, {
            cookie: archivistCookie,
          })
        )
      ).status,
      404
    )

    await sql(
      "UPDATE meetings SET status = 'CLOSED', closed_at = NOW() WHERE id = $1",
      [meetingId]
    )

    const archivistListRes = await b.listProposalsRoute(
      request(`${PROPOSALS}?meetingId=${meetingId}`, {
        cookie: archivistCookie,
      })
    )
    assert.equal(archivistListRes.status, 200)
    const archivistList = await archivistListRes.json()
    assert.equal(archivistList.page.total, 1)
    assert.equal(archivistList.data[0].id, propApprovedId)

    const unlinkedAdmin = await signInAs("admin@comite.test")
    assert.equal(
      (
        await b.listProposalsRoute(
          request(`${PROPOSALS}?meetingId=${meetingId}`, {
            cookie: unlinkedAdmin,
          })
        )
      ).status,
      404
    )

    // Exercer la règle ADMIN avec un membre déjà participant à cette réunion de test.
    await sql(
      "UPDATE accounts SET role = 'ADMIN' WHERE email = 'sub.agenda@comite.test'"
    )
    const linkedAdmin = await signInAs("sub.agenda@comite.test")
    const linkedAdminList = await b.listProposalsRoute(
      request(`${PROPOSALS}?meetingId=${meetingId}`, { cookie: linkedAdmin })
    )
    assert.equal(linkedAdminList.status, 200)
    assert.deepEqual(
      (await linkedAdminList.json()).data.map(({ id }: { id: string }) => id),
      [propApprovedId]
    )
    assert.equal(
      (
        await b.getProposalRoute(
          request(`${PROPOSALS}/${propRejectedId}`, { cookie: linkedAdmin }),
          routeParams(propRejectedId)
        )
      ).status,
      404
    )

    // L'archiviste ne peut pas lire un point PROPOSED ou REJECTED (404)
    assert.equal(
      (
        await b.getProposalRoute(
          request(`${PROPOSALS}/${propProposedId}`, {
            cookie: archivistCookie,
          }),
          routeParams(propProposedId)
        )
      ).status,
      404
    )
  })
})

describe("cycle de proposition, édition et revue présidentielle", () => {
  it("permet à la secrétaire de proposer et éditer son point, lui interdit de le valider, et exige un motif non vide au rejet", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSecretary] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const meetingRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance Revue Agenda",
          meetingDate: "2026-10-18",
          startTime: "10:00",
          endTime: "12:00",
          location: "Salle A",
          memberIds: [accSecretary.member_id, accPresident.member_id],
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await meetingRes.json()).data.id

    // Validation stricte : titre vide ou espaces seuls -> 400, champ interdit (status) -> 400
    assert.equal(
      (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "   " }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).status,
      400
    )

    assert.equal(
      (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Valide", status: "APPROVED" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).status,
      400
    )

    // Création nominale par SECRETARY -> 201 + audit + notification PROPOSITION_AGENDA au président
    const createRes = await b.createProposalRoute(
      request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
        ...jsonReq("POST", {
          title: "Bilan budgétaire Q3",
          description: "Version initiale",
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(createRes.status, 201)
    const created = (await createRes.json()).data
    assert.equal(created.status, "PROPOSED")
    assert.equal(created.author.id, accSecretary.member_id)
    assert.equal(created.reviewer, null)
    assert.equal(created.sortOrder, null)

    const propNotifs = await sql(
      "SELECT id FROM notifications WHERE target_id = $1 AND kind = 'proposition-agenda' AND recipient_account_id = $2",
      [created.id, accPresident.id]
    )
    assert.equal(propNotifs.length, 1)

    // Édition de son propre point par la secrétaire -> 200
    const patchRes = await b.updateProposalRoute(
      request(`${PROPOSALS}/${created.id}`, {
        ...jsonReq("PATCH", {
          title: "Bilan budgétaire Q3 révisé",
          description: "Version complétée",
        }),
        cookie: secretary,
      }),
      routeParams(created.id)
    )
    assert.equal(patchRes.status, 200)
    const edited = (await patchRes.json()).data
    assert.equal(edited.title, "Bilan budgétaire Q3 révisé")
    assert.equal(edited.status, "PROPOSED")

    // La secrétaire ne peut pas valider/rejeter (403 FORBIDDEN)
    const secReviewRes = await b.reviewProposalRoute(
      request(`${PROPOSALS}/${created.id}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: secretary,
      }),
      routeParams(created.id)
    )
    assert.equal(secReviewRes.status, 403)

    // Rejet avec motif composé uniquement d'espaces -> 400
    const blankNoteRes = await b.reviewProposalRoute(
      request(`${PROPOSALS}/${created.id}/review`, {
        ...jsonReq("POST", { decision: "REJECTED", reviewNote: "    " }),
        cookie: president,
      }),
      routeParams(created.id)
    )
    assert.equal(blankNoteRes.status, 400)

    // Rejet nominal par PRESIDENT -> 200 + notification REVUE_AGENDA à la secrétaire
    const rejectRes = await b.reviewProposalRoute(
      request(`${PROPOSALS}/${created.id}/review`, {
        ...jsonReq("POST", {
          decision: "REJECTED",
          reviewNote: "Attendre la clôture comptable définitive",
        }),
        cookie: president,
      }),
      routeParams(created.id)
    )
    assert.equal(rejectRes.status, 200)
    const rejected = (await rejectRes.json()).data
    assert.equal(rejected.status, "REJECTED")
    assert.equal(rejected.reviewer.id, accPresident.member_id)
    assert.equal(
      rejected.reviewNote,
      "Attendre la clôture comptable définitive"
    )
    assert.ok(rejected.reviewedAt)

    const revNotifs = await sql(
      "SELECT id FROM notifications WHERE target_id = $1 AND kind = 'revue-agenda' AND recipient_account_id = $2",
      [created.id, accSecretary.id]
    )
    assert.equal(revNotifs.length, 1)

    // Une proposition déjà revue ne peut plus être re-revue (409 AGENDA_ALREADY_REVIEWED)
    const secondReviewRes = await b.reviewProposalRoute(
      request(`${PROPOSALS}/${created.id}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(created.id)
    )
    assert.equal(secondReviewRes.status, 409)
    assert.equal(
      (await secondReviewRes.json()).error.code,
      "AGENDA_ALREADY_REVIEWED"
    )
  })
})

describe("ordre officiel et réordonnancement", () => {
  it("projette uniquement les points APPROVED dans le détail de réunion et l'ordre officiel, et valide l'ensemble exact au réordonnancement", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    // Créer 2 réunions distinctes
    const m1Res = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Réunion Ordre 1",
          meetingDate: "2026-11-05",
          startTime: "09:00",
          endTime: "11:00",
          location: "Salle A",
          memberIds: [accSecretary.member_id, accPresident.member_id],
        }),
        cookie: secretary,
      })
    )
    const m1Id = (await m1Res.json()).data.id

    const m2Res = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Réunion Ordre 2",
          meetingDate: "2026-11-12",
          startTime: "09:00",
          endTime: "11:00",
          location: "Salle B",
          memberIds: [accSecretary.member_id, accPresident.member_id],
        }),
        cookie: secretary,
      })
    )
    const m2Id = (await m2Res.json()).data.id

    // Créer 3 points sur m1 (2 approuvés, 1 en attente) et 1 point approuvé sur m2
    const p1Id = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${m1Id}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point Alpha" }),
            cookie: secretary,
          }),
          routeParams(m1Id)
        )
      ).json()
    ).data.id

    const p2Id = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${m1Id}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point Beta" }),
            cookie: secretary,
          }),
          routeParams(m1Id)
        )
      ).json()
    ).data.id

    const pPendingId = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${m1Id}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point Gamma (non validé)" }),
            cookie: secretary,
          }),
          routeParams(m1Id)
        )
      ).json()
    ).data.id

    const pOtherMeetingId = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${m2Id}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point Autre Réunion" }),
            cookie: secretary,
          }),
          routeParams(m2Id)
        )
      ).json()
    ).data.id

    // Approuver p1 (rang 1), p2 (rang 2) et pOtherMeeting (rang 1 sur m2)
    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${p1Id}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(p1Id)
    )
    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${p2Id}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(p2Id)
    )
    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${pOtherMeetingId}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(pOtherMeetingId)
    )

    // Vérifier que l'ordre officiel ET le détail de réunion ne contiennent que [p1, p2]
    const officialRes = await b.getOfficialAgendaRoute(
      request(`${MEETINGS}/${m1Id}/agenda`, { cookie: secretary }),
      routeParams(m1Id)
    )
    assert.equal(officialRes.status, 200)
    const official = (await officialRes.json()).data
    assert.deepEqual(
      official.map((p: { id: string }) => p.id),
      [p1Id, p2Id]
    )
    assert.ok(!official.some((p: { id: string }) => p.id === pPendingId))

    const meetingDetailRes = await b.getMeetingRoute(
      request(`${MEETINGS}/${m1Id}`, { cookie: secretary }),
      routeParams(m1Id)
    )
    const meetingDetail = (await meetingDetailRes.json()).data
    assert.deepEqual(
      meetingDetail.agenda.map((p: { id: string }) => p.id),
      [p1Id, p2Id, pPendingId]
    )

    // Réordonnancement invalide 1 : doublon -> 400
    assert.equal(
      (
        await b.reorderAgendaRoute(
          request(`${MEETINGS}/${m1Id}/agenda/order`, {
            ...jsonReq("PUT", { proposalIds: [p1Id, p1Id] }),
            cookie: president,
          }),
          routeParams(m1Id)
        )
      ).status,
      400
    )

    // Réordonnancement invalide 2 : point manquant -> 409 AGENDA_ORDER_CONFLICT
    const missingRes = await b.reorderAgendaRoute(
      request(`${MEETINGS}/${m1Id}/agenda/order`, {
        ...jsonReq("PUT", { proposalIds: [p1Id] }),
        cookie: president,
      }),
      routeParams(m1Id)
    )
    assert.equal(missingRes.status, 409)
    assert.equal((await missingRes.json()).error.code, "AGENDA_ORDER_CONFLICT")

    // Réordonnancement invalide 3 : point d'une autre réunion -> 409 AGENDA_ORDER_CONFLICT
    const foreignRes = await b.reorderAgendaRoute(
      request(`${MEETINGS}/${m1Id}/agenda/order`, {
        ...jsonReq("PUT", { proposalIds: [p1Id, pOtherMeetingId] }),
        cookie: president,
      }),
      routeParams(m1Id)
    )
    assert.equal(foreignRes.status, 409)

    // Réordonnancement nominal [p2Id, p1Id] par PRESIDENT -> 200
    const reorderOkRes = await b.reorderAgendaRoute(
      request(`${MEETINGS}/${m1Id}/agenda/order`, {
        ...jsonReq("PUT", { proposalIds: [p2Id, p1Id] }),
        cookie: president,
      }),
      routeParams(m1Id)
    )
    assert.equal(reorderOkRes.status, 200)
    const reordered = (await reorderOkRes.json()).data
    assert.deepEqual(
      reordered.map((p: { id: string; sortOrder: number }) => ({
        id: p.id,
        sortOrder: p.sortOrder,
      })),
      [
        { id: p2Id, sortOrder: 1 },
        { id: p1Id, sortOrder: 2 },
      ]
    )
  })
})

describe("retrait, verrouillage et concurrence transactionnelle", () => {
  it("autorise le retrait par l'auteur, le refuse pour un tiers, pour un point approuvé ou référencé, et verrouille après démarrage/annulation", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const member = await signInAs("membre@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )
    const [accMember] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    const meetingRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Réunion Retrait & Verrouillage",
          meetingDate: "2026-11-20",
          startTime: "09:00",
          endTime: "11:00",
          location: "Salle C",
          memberIds: [
            accSecretary.member_id,
            accPresident.member_id,
            accMember.member_id,
          ],
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await meetingRes.json()).data.id

    // 1. Proposition de member -> refus de suppression par un tiers (secretary -> 403), puis suppression par member (204)
    const memberPropId = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point du membre à retirer" }),
            cookie: member,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    const deleteByOtherRes = await b.deleteProposalRoute(
      request(`${PROPOSALS}/${memberPropId}`, {
        method: "DELETE",
        cookie: secretary,
      }),
      routeParams(memberPropId)
    )
    assert.equal(deleteByOtherRes.status, 403)

    const deleteByAuthorRes = await b.deleteProposalRoute(
      request(`${PROPOSALS}/${memberPropId}`, {
        method: "DELETE",
        cookie: member,
      }),
      routeParams(memberPropId)
    )
    assert.equal(deleteByAuthorRes.status, 204)

    // 2. Proposition référencée par une décision -> refus (409 AGENDA_PROPOSAL_REFERENCED)
    const refPropId = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point référencé" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    await sql(
      `INSERT INTO decisions (id, meeting_id, agenda_proposal_id, reference, title, decision_date, status)
       VALUES (gen_random_uuid(), $1, $2, 'DEC-AGENDA-REF-01', 'Décision liée', '2026-11-20', 'PENDING')`,
      [meetingId, refPropId]
    )

    const deleteRefRes = await b.deleteProposalRoute(
      request(`${PROPOSALS}/${refPropId}`, {
        method: "DELETE",
        cookie: secretary,
      }),
      routeParams(refPropId)
    )
    assert.equal(deleteRefRes.status, 409)
    assert.equal(
      (await deleteRefRes.json()).error.code,
      "AGENDA_PROPOSAL_REFERENCED"
    )

    // 3. Point APPROVED -> retrait refusé (409 AGENDA_ALREADY_REVIEWED)
    const approvedPropId = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point approuvé non retirable" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${approvedPropId}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(approvedPropId)
    )

    const deleteApprovedRes = await b.deleteProposalRoute(
      request(`${PROPOSALS}/${approvedPropId}`, {
        method: "DELETE",
        cookie: secretary,
      }),
      routeParams(approvedPropId)
    )
    assert.equal(deleteApprovedRes.status, 409)

    // 4. Annulation de la réunion -> nouvelle proposition refusée (409 AGENDA_LOCKED)
    await b.cancelMeetingRoute(
      request(`${MEETINGS}/${meetingId}/cancel`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(meetingId)
    )

    const proposeCancelledRes = await b.createProposalRoute(
      request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
        ...jsonReq("POST", { title: "Après annulation" }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(proposeCancelledRes.status, 409)
    assert.equal((await proposeCancelledRes.json()).error.code, "AGENDA_LOCKED")
  })

  it("sérialise une revue présidentielle concurrente avec un démarrage de réunion", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const meetingRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Réunion Concurrence Agenda",
          meetingDate: "2026-12-10",
          startTime: "14:00",
          endTime: "16:00",
          location: "Salle D",
          memberIds: [accSecretary.member_id, accPresident.member_id],
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await meetingRes.json()).data.id

    // Créer un 1er point déjà approuvé pour rendre la réunion démarrable
    const p1Id = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point initial validé" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    await b.reviewProposalRoute(
      request(`${PROPOSALS}/${p1Id}/review`, {
        ...jsonReq("POST", { decision: "APPROVED" }),
        cookie: president,
      }),
      routeParams(p1Id)
    )

    // Créer un 2e point en attente qui sera revu en parallèle du démarrage de séance
    const p2Id = (
      await (
        await b.createProposalRoute(
          request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
            ...jsonReq("POST", { title: "Point concurrent" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    const [startRes, reviewRes] = await Promise.all([
      b.startMeetingRoute(
        request(`${MEETINGS}/${meetingId}/start`, {
          method: "POST",
          cookie: president,
        }),
        routeParams(meetingId)
      ),
      b.reviewProposalRoute(
        request(`${PROPOSALS}/${p2Id}/review`, {
          ...jsonReq("POST", { decision: "APPROVED" }),
          cookie: president,
        }),
        routeParams(p2Id)
      ),
    ])

    // Le démarrage réussit (200) ; la revue soit passe avant démarrage (200), soit est bloquée par AGENDA_LOCKED (409)
    assert.equal(startRes.status, 200)
    assert.ok(
      reviewRes.status === 200 || reviewRes.status === 409,
      `Statut revue inattendu : ${reviewRes.status}`
    )

    const [propRow] = await sql<{ status: string }>(
      "SELECT status FROM agenda_proposals WHERE id = $1",
      [p2Id]
    )
    const notifs = await sql(
      "SELECT id FROM notifications WHERE target_id = $1 AND kind = 'revue-agenda'",
      [p2Id]
    )

    if (reviewRes.status === 200) {
      assert.equal(propRow.status, "APPROVED")
      assert.equal(notifs.length, 1)
    } else {
      assert.equal(propRow.status, "PROPOSED")
      assert.equal(notifs.length, 0)
    }
  })
})
