import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier du module committee
 * (membres, mandats, sièges, suppléances, historique, RBAC, transactions).
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement : pnpm test:backend
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const MEMBERS = "/api/v1/members"
const SEATS = "/api/v1/seats"

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    signInModule,
    membersModule,
    memberIdModule,
    memberMandatesModule,
    mandateIdModule,
    seatsModule,
    seatIdModule,
    workflowsModule,
    rateLimit,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/members/route"),
    import("@/app/api/v1/members/[id]/route"),
    import("@/app/api/v1/members/[id]/mandates/route"),
    import("@/app/api/v1/mandates/[id]/route"),
    import("@/app/api/v1/seats/route"),
    import("@/app/api/v1/seats/[id]/route"),
    import("@backend/workflows/mandate-changes"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])

  return {
    signInRoute: signInModule.POST,
    listMembersRoute: membersModule.GET,
    createMemberRoute: membersModule.POST,
    getMemberRoute: memberIdModule.GET,
    updateMemberRoute: memberIdModule.PATCH,
    deleteMemberRoute: memberIdModule.DELETE,
    listMemberMandatesRoute: memberMandatesModule.GET,
    createMandateRoute: memberMandatesModule.POST,
    updateMandateRoute: mandateIdModule.PATCH,
    listSeatsRoute: seatsModule.GET,
    createSeatRoute: seatsModule.POST,
    updateSeatRoute: seatIdModule.PATCH,
    workflows: workflowsModule,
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

describe("autorisations et sécurité (RBAC)", () => {
  it("refuse les requêtes non authentifiées (401)", async () => {
    assert.equal((await b.listMembersRoute(request(MEMBERS))).status, 401)
    assert.equal((await b.listSeatsRoute(request(SEATS))).status, 401)
    assert.equal(
      (
        await b.createSeatRoute(
          request(SEATS, jsonReq("POST", { label: "Siège Anonyme" }))
        )
      ).status,
      401
    )
  })

  it("autorise la consultation à tous les rôles (MEMBER, PRESIDENT, SECRETARY, ARCHIVIST)", async () => {
    for (const email of [
      "membre@comite.test",
      "president@comite.test",
      "secretaire@comite.test",
      "archives@comite.test",
    ]) {
      const cookie = await signInAs(email)
      assert.equal(
        (await b.listMembersRoute(request(MEMBERS, { cookie }))).status,
        200,
        email
      )
      assert.equal(
        (await b.listSeatsRoute(request(SEATS, { cookie }))).status,
        200,
        email
      )
    }
  })

  it("réserve les mutations (membres, mandats, sièges) à ADMIN (403 pour les autres rôles)", async () => {
    const memberCookie = await signInAs("president@comite.test")
    const [seat] = await sql<{ id: string }>("SELECT id FROM seats LIMIT 1")
    const [existingMember] = await sql<{ id: string }>(
      "SELECT id FROM members LIMIT 1"
    )

    const createSeatRes = await b.createSeatRoute(
      request(SEATS, {
        ...jsonReq("POST", { label: "Siège Interdit" }),
        cookie: memberCookie,
      })
    )
    assert.equal(createSeatRes.status, 403)
    assert.equal((await createSeatRes.json()).error.code, "FORBIDDEN")

    const createMemberRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Test Interdit",
          email: "interdit@comite.test",
          mandate: {
            seatId: seat.id,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2028-01-01",
            endDate: "2028-12-31",
          },
        }),
        cookie: memberCookie,
      })
    )
    assert.equal(createMemberRes.status, 403)

    const deleteMemberRes = await b.deleteMemberRoute(
      request(`${MEMBERS}/${existingMember.id}`, {
        method: "DELETE",
        cookie: memberCookie,
      }),
      routeParams(existingMember.id)
    )
    assert.equal(deleteMemberRes.status, 403)
  })
})

describe("gestion des sièges et suppléances", () => {
  it("crée, modifie un siège et détecte les doublons de libellé (409)", async () => {
    const admin = await signInAs("admin@comite.test")

    const createRes = await b.createSeatRoute(
      request(SEATS, {
        ...jsonReq("POST", { label: "Siège Test Unitaire" }),
        cookie: admin,
      })
    )
    assert.equal(createRes.status, 201)
    const { data: created } = await createRes.json()
    assert.equal(created.label, "Siège Test Unitaire")

    // Doublon refusé
    const dupRes = await b.createSeatRoute(
      request(SEATS, {
        ...jsonReq("POST", { label: "Siège Test Unitaire" }),
        cookie: admin,
      })
    )
    assert.equal(dupRes.status, 409)

    // Renommage
    const patchRes = await b.updateSeatRoute(
      request(`${SEATS}/${created.id}`, {
        ...jsonReq("PATCH", { label: "Siège Test Renommé" }),
        cookie: admin,
      }),
      routeParams(created.id)
    )
    assert.equal(patchRes.status, 200)
    assert.equal((await patchRes.json()).data.label, "Siège Test Renommé")
  })

  it("autorise un titulaire et un suppléant simultanés sur un même siège, mais refuse deux titulaires ou deux suppléants", async () => {
    const admin = await signInAs("admin@comite.test")

    // Créer un siège dédié pour isoler la période
    const seatRes = await b.createSeatRoute(
      request(SEATS, {
        ...jsonReq("POST", { label: "Siège Binôme Test" }),
        cookie: admin,
      })
    )
    const seatId = (await seatRes.json()).data.id

    // 1. Titulaire sur 2026
    const titRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Titulaire Binôme",
          email: "titulaire.binome@comite.test",
          mandate: {
            seatId,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2026-01-01",
            endDate: "2026-12-31",
          },
        }),
        cookie: admin,
      })
    )
    assert.equal(titRes.status, 201)

    // 2. Suppléant sur la même période -> accepté
    const subRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Suppléant Binôme",
          email: "suppleant.binome@comite.test",
          mandate: {
            seatId,
            function: "MEMBER",
            kind: "SUBSTITUTE",
            startDate: "2026-01-01",
            endDate: "2026-12-31",
          },
        }),
        cookie: admin,
      })
    )
    assert.equal(subRes.status, 201)

    // 3. Deuxième titulaire sur une période qui chevauche -> refusé (409)
    // ET rollback complet de la création du membre (atomicité MET-03)
    const conflictTitRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Deuxième Titulaire",
          email: "deuxieme.titulaire@comite.test",
          mandate: {
            seatId,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2026-06-01",
            endDate: "2026-12-31",
          },
        }),
        cookie: admin,
      })
    )
    assert.equal(conflictTitRes.status, 409)

    // Vérifier qu'aucun membre orphelin n'a été laissé en base
    const orphan = await sql(
      "SELECT id FROM members WHERE email = 'deuxieme.titulaire@comite.test'"
    )
    assert.equal(orphan.length, 0)

    // 4. Vérifier l'occupation du siège à la date 2026-06-15
    const seatsAtDateRes = await b.listSeatsRoute(
      request(`${SEATS}?asOf=2026-06-15`, { cookie: admin })
    )
    assert.equal(seatsAtDateRes.status, 200)
    const seatsList = (await seatsAtDateRes.json()).data
    const targetSeat = seatsList.find((s: { id: string }) => s.id === seatId)
    assert.equal(targetSeat.titular.memberName, "Titulaire Binôme")
    assert.equal(targetSeat.substitute.memberName, "Suppléant Binôme")

    // Vérifier les helpers réutilisables pour Réunions/Scrutins
    const activeSeats = await b.workflows.getActiveSeatsOnDate(
      b.prisma,
      "2026-06-15"
    )
    assert.ok(activeSeats.some((s) => s.id === seatId))
  })
})

describe("annuaire des membres, mandats et intégrité historique (MET-03 / MET-04)", () => {
  it("recherche, filtre par fonction et pagine les membres", async () => {
    const admin = await signInAs("admin@comite.test")

    const res = await b.listMembersRoute(
      request(`${MEMBERS}?function=PRESIDENT&page=1&pageSize=5`, {
        cookie: admin,
      })
    )
    assert.equal(res.status, 200)
    const { data: result } = await res.json()
    assert.equal(result.page.number, 1)
    assert.equal(result.page.size, 5)
    assert.ok(result.data.length >= 1)
    assert.equal(result.data[0].currentMandate.function, "PRESIDENT")
  })

  it("renvoie le mandat correspondant à l'ensemble des filtres, même s'il est terminé", async () => {
    const admin = await signInAs("admin@comite.test")
    const [seat] = await sql<{ id: string }>(
      "SELECT id FROM seats WHERE label = 'Siège 06'"
    )
    const response = await b.listMembersRoute(
      request(
        `${MEMBERS}?q=fares.mezi&status=ended&kind=TITULAR&function=MEMBER&seatId=${seat.id}`,
        { cookie: admin }
      )
    )
    assert.equal(response.status, 200)
    const { data: result } = await response.json()
    assert.equal(result.page.total, 1)
    assert.equal(result.data[0].fullName, "Fares Mezi")
    assert.equal(result.data[0].currentMandate, null)
    assert.equal(result.data[0].matchingMandate.status, "ended")
    assert.equal(result.data[0].matchingMandate.seatId, seat.id)
    assert.equal(result.data[0].matchingMandate.endDate, "2026-06-30")
  })

  it("distingue un identifiant mal formé (400) d'un UUID inconnu (404)", async () => {
    const cookie = await signInAs("admin@comite.test")
    const unknown = "b2ee36b9-e723-4cf6-8100-ee283625bc1c"
    for (const [id, status] of [
      ["m1", 400],
      [unknown, 404],
    ] as const) {
      const response = await b.getMemberRoute(
        request(`${MEMBERS}/${id}`, { cookie }),
        routeParams(id)
      )
      assert.equal(response.status, status)
    }
  })

  it("refuse la création avec période invalide (fin < début) ou email déjà utilisé", async () => {
    const admin = await signInAs("admin@comite.test")
    const [seat] = await sql<{ id: string }>("SELECT id FROM seats LIMIT 1")

    const badDateRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Date Invalide",
          email: "date.invalide@comite.test",
          mandate: {
            seatId: seat.id,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2026-10-10",
            endDate: "2026-10-09",
          },
        }),
        cookie: admin,
      })
    )
    assert.equal(badDateRes.status, 400)

    const dupEmailRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Email Déjà Pris",
          email: "titulaire.binome@comite.test",
          mandate: {
            seatId: seat.id,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2029-01-01",
            endDate: "2029-12-31",
          },
        }),
        cookie: admin,
      })
    )
    assert.equal(dupEmailRes.status, 409)
  })

  it("renouvelle un mandat sans écraser l'historique et détecte les chevauchements", async () => {
    const admin = await signInAs("admin@comite.test")
    const seatRes = await b.createSeatRoute(
      request(SEATS, {
        ...jsonReq("POST", { label: "Siège Renouvellement Test" }),
        cookie: admin,
      })
    )
    const seatId = (await seatRes.json()).data.id

    const createRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Membre Renouvelé",
          email: "renouvele@comite.test",
          mandate: {
            seatId,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2026-01-01",
            endDate: "2026-12-31",
          },
        }),
        cookie: admin,
      })
    )
    const member = (await createRes.json()).data
    assert.equal(member.account, null) // Pas de compte créé automatiquement

    // Chevauchement sur le dernier jour inclusif (2026-12-31) -> 409
    const overlapRes = await b.createMandateRoute(
      request(`${MEMBERS}/${member.id}/mandates`, {
        ...jsonReq("POST", {
          seatId,
          function: "MEMBER",
          kind: "TITULAR",
          startDate: "2026-12-31",
          endDate: "2027-12-31",
        }),
        cookie: admin,
      }),
      routeParams(member.id)
    )
    assert.equal(overlapRes.status, 409)

    // Renouvellement contigu valide à partir du lendemain (2027-01-01) -> 201
    const renewRes = await b.createMandateRoute(
      request(`${MEMBERS}/${member.id}/mandates`, {
        ...jsonReq("POST", {
          seatId,
          function: "MEMBER",
          kind: "TITULAR",
          startDate: "2027-01-01",
          endDate: "2027-12-31",
        }),
        cookie: admin,
      }),
      routeParams(member.id)
    )
    assert.equal(renewRes.status, 201)

    // Historique préservé : 2 mandats distincts
    const historyRes = await b.listMemberMandatesRoute(
      request(`${MEMBERS}/${member.id}/mandates`, { cookie: admin }),
      routeParams(member.id)
    )
    assert.equal(historyRes.status, 200)
    const history = (await historyRes.json()).data
    assert.equal(history.length, 2)
  })

  it("protège les mandats historiques (MET-04) et refuse la suppression d'un membre référencé", async () => {
    const admin = await signInAs("admin@comite.test")

    // Trouver un mandat du seed déjà référencé dans un vote ou une séance clôturée
    const [histMandate] = await sql<{ id: string; member_id: string }>(
      `SELECT m.id, m.member_id FROM mandates m
       JOIN ballot_votes bv ON bv.mandate_id = m.id
       LIMIT 1`
    )
    assert.ok(histMandate, "Mandat historique attendu dans le seed")

    // Tentative de modification d'un mandat historique -> 409
    const patchHistRes = await b.updateMandateRoute(
      request(`/api/v1/mandates/${histMandate.id}`, {
        ...jsonReq("PATCH", { endDate: "2030-12-31" }),
        cookie: admin,
      }),
      routeParams(histMandate.id)
    )
    assert.equal(patchHistRes.status, 409)

    // Tentative de suppression d'un membre référencé -> 409
    const delRefRes = await b.deleteMemberRoute(
      request(`${MEMBERS}/${histMandate.member_id}`, {
        method: "DELETE",
        cookie: admin,
      }),
      routeParams(histMandate.member_id)
    )
    assert.equal(delRefRes.status, 409)
  })

  it("revalide les participations aux réunions planifiées lors de la modification des dates d'un mandat (MET-04 / MET-05)", async () => {
    const admin = await signInAs("admin@comite.test")
    const seatRes = await b.createSeatRoute(
      request(SEATS, {
        ...jsonReq("POST", { label: "Siège Réunion Planifiée" }),
        cookie: admin,
      })
    )
    const seatId = (await seatRes.json()).data.id

    const createRes = await b.createMemberRoute(
      request(MEMBERS, {
        ...jsonReq("POST", {
          fullName: "Participant Planifié",
          email: "planifie@comite.test",
          mandate: {
            seatId,
            function: "MEMBER",
            kind: "TITULAR",
            startDate: "2028-01-01",
            endDate: "2028-12-31",
          },
        }),
        cookie: admin,
      })
    )
    const member = (await createRes.json()).data
    const mandateId = member.mandates[0].id

    // Insérer une réunion PLANNED le 2028-10-15 et y inscrire ce membre
    const [meeting] = await sql<{ id: string }>(
      `INSERT INTO meetings (id, title, location, description, meeting_date, start_time, end_time, status)
       VALUES (gen_random_uuid(), 'Séance Test', 'Salle A', 'Test', '2028-10-15', '09:00:00', '11:00:00', 'PLANNED')
       RETURNING id`
    )
    await sql(
      `INSERT INTO meeting_participants (id, meeting_id, member_id, mandate_id)
       VALUES (gen_random_uuid(), $1, $2, $3)`,
      [meeting.id, member.id, mandateId]
    )

    // Raccourcir le mandat au 2028-06-30 : la participation du 2028-10-15 doit être retirée automatiquement
    const patchRes = await b.updateMandateRoute(
      request(`/api/v1/mandates/${mandateId}`, {
        ...jsonReq("PATCH", { endDate: "2028-06-30" }),
        cookie: admin,
      }),
      routeParams(mandateId)
    )
    assert.equal(patchRes.status, 200)

    const remaining = await sql(
      "SELECT id FROM meeting_participants WHERE meeting_id = $1 AND member_id = $2",
      [meeting.id, member.id]
    )
    assert.equal(remaining.length, 0)

    // Maintenant que le membre n'a plus aucune référence, sa suppression réussit (204)
    const delRes = await b.deleteMemberRoute(
      request(`${MEMBERS}/${member.id}`, {
        method: "DELETE",
        cookie: admin,
      }),
      routeParams(member.id)
    )
    assert.equal(delRes.status, 204)
  })
})
