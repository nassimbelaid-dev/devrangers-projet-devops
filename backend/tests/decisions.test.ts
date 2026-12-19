import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier du module décisions
 * (création présidentielle en séance, refus hors séance/rôle, lien agenda,
 * unicité de référence, périmètre de lecture, issues ADOPTED/REJECTED/QUORUM_NOT_REACHED,
 * reprise historique et contrat partagé avec Actions).
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement : pnpm test:backend
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const MEETINGS = "/api/v1/meetings"
const DECISIONS = "/api/v1/decisions"

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    signInModule,
    meetingsModule,
    meetingStartModule,
    meetingProposalsModule,
    reviewProposalModule,
    meetingDecisionsModule,
    decisionsModule,
    decisionIdModule,
    decisionsServiceModule,
    rateLimit,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/meetings/route"),
    import("@/app/api/v1/meetings/[id]/start/route"),
    import("@/app/api/v1/meetings/[id]/agenda-proposals/route"),
    import("@/app/api/v1/agenda-proposals/[id]/review/route"),
    import("@/app/api/v1/meetings/[id]/decisions/route"),
    import("@/app/api/v1/decisions/route"),
    import("@/app/api/v1/decisions/[id]/route"),
    import("@backend/modules/deliberations/decisions.service"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])

  return {
    signInRoute: signInModule.POST,
    createMeetingRoute: meetingsModule.POST,
    startMeetingRoute: meetingStartModule.POST,
    createProposalRoute: meetingProposalsModule.POST,
    reviewProposalRoute: reviewProposalModule.POST,
    createDecisionRoute: meetingDecisionsModule.POST,
    listDecisionsRoute: decisionsModule.GET,
    getDecisionRoute: decisionIdModule.GET,
    requireAdoptedDecisionForAction:
      decisionsServiceModule.requireAdoptedDecisionForAction,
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

async function createInProgressMeeting(
  secretaryCookie: string,
  presidentCookie: string,
  memberIds: string[],
  meetingDate = "2026-10-15"
) {
  const meetingRes = await b.createMeetingRoute(
    request(MEETINGS, {
      ...jsonReq("POST", {
        title: `Séance Décisions ${meetingDate}`,
        meetingDate,
        startTime: "09:00",
        endTime: "12:00",
        location: "Salle du Conseil",
        memberIds,
      }),
      cookie: secretaryCookie,
    })
  )
  assert.equal(meetingRes.status, 201)
  const meetingId = (await meetingRes.json()).data.id

  const propRes = await b.createProposalRoute(
    request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
      ...jsonReq("POST", { title: "Point validé pour séance" }),
      cookie: secretaryCookie,
    }),
    routeParams(meetingId)
  )
  assert.equal(propRes.status, 201)
  const proposalId = (await propRes.json()).data.id

  const reviewRes = await b.reviewProposalRoute(
    request(`/api/v1/agenda-proposals/${proposalId}/review`, {
      ...jsonReq("POST", { decision: "APPROVED" }),
      cookie: presidentCookie,
    }),
    routeParams(proposalId)
  )
  assert.equal(reviewRes.status, 200)

  const startRes = await b.startMeetingRoute(
    request(`${MEETINGS}/${meetingId}/start`, {
      method: "POST",
      cookie: presidentCookie,
    }),
    routeParams(meetingId)
  )
  assert.equal(startRes.status, 200)

  return { meetingId, proposalId }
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
  await sql("DELETE FROM account_sessions")
})

after(async () => {
  await b?.prisma.$disconnect()
})

/* ---------------------------------- Tests ----------------------------------- */

describe("création de décision, validation métier et intégrité", () => {
  it("autorise le président en séance IN_PROGRESS, refuse les autres rôles et refuse hors séance", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const member = await signInAs("membre@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'president@comite.test'"
    )
    const [accMember] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    // 1. Réunion encore PLANNED -> refus 409 DECISION_MEETING_STATE_CONFLICT
    const plannedRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance Planifiée",
          meetingDate: "2026-10-10",
          startTime: "09:00",
          endTime: "11:00",
          location: "Salle A",
          memberIds: [accSecretary.member_id, accPresident.member_id],
        }),
        cookie: secretary,
      })
    )
    const plannedMeetingId = (await plannedRes.json()).data.id

    const notStartedRes = await b.createDecisionRoute(
      request(`${MEETINGS}/${plannedMeetingId}/decisions`, {
        ...jsonReq("POST", { title: "Décision trop tôt" }),
        cookie: president,
      }),
      routeParams(plannedMeetingId)
    )
    assert.equal(notStartedRes.status, 409)
    assert.equal(
      (await notStartedRes.json()).error.code,
      "DECISION_MEETING_STATE_CONFLICT"
    )

    // 2. Réunion démarrée (IN_PROGRESS)
    const { meetingId, proposalId } = await createInProgressMeeting(
      secretary,
      president,
      [accSecretary.member_id, accPresident.member_id, accMember.member_id],
      "2026-10-15"
    )

    // 3. Le président est le seul rôle qui peut créer la décision.
    for (const cookie of [
      secretary,
      member,
      await signInAs("sara@comite.test"),
      await signInAs("archives@comite.test"),
      await signInAs("admin@comite.test"),
    ]) {
      const forbiddenRes = await b.createDecisionRoute(
        request(`${MEETINGS}/${meetingId}/decisions`, {
          ...jsonReq("POST", { title: "Tentative non autorisée" }),
          cookie,
        }),
        routeParams(meetingId)
      )
      assert.equal(forbiddenRes.status, 403)
    }

    // 4. Validation stricte Zod -> 400 (titre vide ou champ inconnu)
    assert.equal(
      (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "   " }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).status,
      400
    )

    assert.equal(
      (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "Valide", status: "ADOPTED" }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).status,
      400
    )

    // 5. Création nominale par PRESIDENT (sans point d'agenda) -> 201 + audit
    const createRes = await b.createDecisionRoute(
      request(`${MEETINGS}/${meetingId}/decisions`, {
        ...jsonReq("POST", { title: "Valider le calendrier" }),
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(createRes.status, 201)
    const created = (await createRes.json()).data
    assert.equal(created.title, "Valider le calendrier")
    assert.equal(created.status, "PENDING")
    assert.equal(created.finalSource, null)
    assert.equal(created.ballotId, null)
    assert.equal(created.blockedReason, null)
    assert.equal(created.decisionDate, "2026-10-15")
    assert.equal(created.agendaProposalId, null)
    assert.match(created.reference, /^DEC-2026-\d{4}$/)

    const audits = await sql(
      "SELECT id FROM audit_events WHERE entity_type = 'DECISION' AND entity_id = $1 AND operation = 'DECISION_CREATED' AND actor_account_id = $2",
      [created.id, accPresident.id]
    )
    assert.equal(audits.length, 1)

    // 6. Création avec agendaProposalId appartenant à cette réunion -> 201
    const linkedRes = await b.createDecisionRoute(
      request(`${MEETINGS}/${meetingId}/decisions`, {
        ...jsonReq("POST", {
          title: "Décision rattachée au point d'ordre du jour",
          description: "Détail de la délibération",
          agendaProposalId: proposalId,
        }),
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(linkedRes.status, 201)
    const linked = (await linkedRes.json()).data
    assert.equal(linked.agendaProposalId, proposalId)
    assert.notEqual(linked.reference, created.reference)

    const [pendingProposal] = await sql<{ id: string }>(
      "INSERT INTO agenda_proposals (id, meeting_id, author_member_id, title) VALUES (gen_random_uuid(), $1, $2, 'Point non validé') RETURNING id",
      [meetingId, accPresident.member_id]
    )
    const nonOfficial = await b.createDecisionRoute(
      request(`${MEETINGS}/${meetingId}/decisions`, {
        ...jsonReq("POST", {
          title: "Rattachement refusé",
          agendaProposalId: pendingProposal.id,
        }),
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(nonOfficial.status, 422)
    assert.equal(
      (await nonOfficial.json()).error.code,
      "DECISION_AGENDA_NOT_APPROVED"
    )
    assert.equal(
      (
        await sql("SELECT id FROM decisions WHERE agenda_proposal_id = $1", [
          pendingProposal.id,
        ])
      ).length,
      0
    )

    const filtered = await b.listDecisionsRoute(
      request(`${DECISIONS}?meetingId=${meetingId}&q=lib%C3%A9ration`, {
        cookie: secretary,
      })
    )
    assert.equal(filtered.status, 200)
    assert.equal((await filtered.json()).data[0].id, linked.id)
  })

  it("rejette avec 422 DECISION_AGENDA_MISMATCH un point visible appartenant à une autre réunion", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const m1 = await createInProgressMeeting(
      secretary,
      president,
      [accSecretary.member_id, accPresident.member_id],
      "2026-11-02"
    )
    const m2 = await createInProgressMeeting(
      secretary,
      president,
      [accSecretary.member_id, accPresident.member_id],
      "2026-11-09"
    )

    const mismatchRes = await b.createDecisionRoute(
      request(`${MEETINGS}/${m1.meetingId}/decisions`, {
        ...jsonReq("POST", {
          title: "Point croisé",
          agendaProposalId: m2.proposalId,
        }),
        cookie: president,
      }),
      routeParams(m1.meetingId)
    )
    assert.equal(mismatchRes.status, 422)
    assert.equal(
      (await mismatchRes.json()).error.code,
      "DECISION_AGENDA_MISMATCH"
    )
  })
})

describe("consultation, issues de scrutin, historique et contrat Actions", () => {
  it("projette les issues ADOPTED, REJECTED, QUORUM_NOT_REACHED, HISTORICAL_IMPORT et applique le périmètre Réunions", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const member = await signInAs("membre@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    // Créer un membre non invité à la réunion
    const [seat] = await sql<{ id: string }>(
      "INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Décisions Vis') RETURNING id"
    )
    const [outsiderMember] = await sql<{ id: string }>(
      `INSERT INTO members (id, full_name, email)
       VALUES (gen_random_uuid(), 'Non Invité Décision', 'noninvite.dec@comite.test')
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
       VALUES (gen_random_uuid(), 'Out', 'Decision', 'out.dec@comite.test', $1, 'MEMBER', true, $2)`,
      [adminAcc.password_hash, outsiderMember.id]
    )
    const outsiderCookie = await signInAs("out.dec@comite.test")
    const [accMember] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    const { meetingId } = await createInProgressMeeting(
      secretary,
      president,
      [accSecretary.member_id, accPresident.member_id, accMember.member_id],
      "2026-12-01"
    )

    // 1. Décision adoptée par scrutin (ADOPTED + BALLOT)
    const dAdoptedId = (
      await (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "Décision adoptée" }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id
    await sql(
      "UPDATE decisions SET status = 'ADOPTED', final_source = 'BALLOT' WHERE id = $1",
      [dAdoptedId]
    )

    // 2. Décision sans quorum (PENDING + scrutin CLOSED avec QUORUM_NOT_REACHED)
    const dNoQuorumId = (
      await (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "Décision sans quorum" }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    const [ballotRow] = await withConnection(run, async (db) => {
      await db.query("BEGIN")
      try {
        const res = await db.query<{ id: string }>(
          `INSERT INTO ballots (id, decision_id, meeting_id, state)
           VALUES (gen_random_uuid(), $1, $2, 'OPEN')
           RETURNING id`,
          [dNoQuorumId, meetingId]
        )
        const ballotId = res.rows[0].id
        await db.query(
          `INSERT INTO ballot_results (
             id, ballot_id, quorum_percent, majority_percent, rule_version,
             active_seat_count, represented_seat_count, quorum_min_seats,
             participation_percent, for_count, against_count, abstain_count,
             votes_cast, uncast_count, expressed_count, snapshot_version,
             quorum_reached, outcome, representation_snapshot, presence_snapshot
           ) VALUES (
             gen_random_uuid(), $1, 60.00, 50.00, 'v1',
             5, 2, 3, 40, 2, 0, 0, 2, 0, 2, 1,
             false, 'QUORUM_NOT_REACHED', '{}'::jsonb, '{}'::jsonb
           )`,
          [ballotId]
        )
        await db.query(
          `UPDATE ballots SET state = 'CLOSED', closed_at = NOW() WHERE id = $1`,
          [ballotId]
        )
        await db.query("COMMIT")
        return res.rows
      } catch (err) {
        await db.query("ROLLBACK")
        throw err
      }
    })

    // 3. Décision historique importée sans scrutin (ADOPTED + HISTORICAL_IMPORT)
    const [dHistorical] = await sql<{ id: string }>(
      `INSERT INTO decisions (
         id, meeting_id, reference, title, description, decision_date,
         status, final_source
       ) VALUES (
         gen_random_uuid(), $1, 'DEC-HIST-2025-001', 'Reprise historique',
         'Import historique', '2025-06-15', 'ADOPTED', 'HISTORICAL_IMPORT'
       ) RETURNING id`,
      [meetingId]
    )

    // Vérifier la lecture pour secretary (invité)
    const listRes = await b.listDecisionsRoute(
      request(`${DECISIONS}?meetingId=${meetingId}`, { cookie: secretary })
    )
    assert.equal(listRes.status, 200)
    const listBody = await listRes.json()
    assert.equal(listBody.page.total, 3)

    const admin = await signInAs("admin@comite.test")
    const adminList = await b.listDecisionsRoute(
      request(`${DECISIONS}?meetingId=${meetingId}`, { cookie: admin })
    )
    assert.equal(adminList.status, 200)
    assert.deepEqual((await adminList.json()).data, listBody.data)

    const noQuorumDetailRes = await b.getDecisionRoute(
      request(`${DECISIONS}/${dNoQuorumId}`, { cookie: secretary }),
      routeParams(dNoQuorumId)
    )
    assert.equal(noQuorumDetailRes.status, 200)
    const noQuorumDetail = (await noQuorumDetailRes.json()).data
    assert.equal(noQuorumDetail.status, "PENDING")
    assert.equal(noQuorumDetail.finalSource, null)
    assert.equal(noQuorumDetail.ballotId, ballotRow.id)
    assert.equal(noQuorumDetail.blockedReason, "QUORUM_NOT_REACHED")
    const memberDetail = await b.getDecisionRoute(
      request(`${DECISIONS}/${dNoQuorumId}`, { cookie: member }),
      routeParams(dNoQuorumId)
    )
    assert.equal(memberDetail.status, 200)
    assert.equal(
      (await memberDetail.json()).data.blockedReason,
      "QUORUM_NOT_REACHED"
    )

    const histDetailRes = await b.getDecisionRoute(
      request(`${DECISIONS}/${dHistorical.id}`, { cookie: secretary }),
      routeParams(dHistorical.id)
    )
    const histDetail = (await histDetailRes.json()).data
    assert.equal(histDetail.reference, "DEC-HIST-2025-001")
    assert.equal(histDetail.status, "ADOPTED")
    assert.equal(histDetail.finalSource, "HISTORICAL_IMPORT")
    assert.equal(histDetail.ballotId, null)

    // Vérifier le périmètre de lecture : non-invité refusé (404)
    assert.equal(
      (
        await b.listDecisionsRoute(
          request(`${DECISIONS}?meetingId=${meetingId}`, {
            cookie: outsiderCookie,
          })
        )
      ).status,
      404
    )
    assert.equal(
      (
        await b.getDecisionRoute(
          request(`${DECISIONS}/${dAdoptedId}`, { cookie: outsiderCookie }),
          routeParams(dAdoptedId)
        )
      ).status,
      404
    )

    // Vérifier le contrat partagé avec le module Actions
    const secretarySession = await b.prisma.account.findUniqueOrThrow({
      where: { email: "secretaire@comite.test" },
      include: { member: true },
    })
    const actor = {
      accountId: secretarySession.id,
      sessionId: "00000000-0000-0000-0000-000000000000",
      email: secretarySession.email,
      firstName: secretarySession.firstName,
      lastName: secretarySession.lastName,
      role: secretarySession.role,
      member: secretarySession.member
        ? {
            id: secretarySession.member.id,
            fullName: secretarySession.member.fullName,
          }
        : null,
    }

    const contractHist = await b.requireAdoptedDecisionForAction(
      actor,
      dHistorical.id
    )
    assert.deepEqual(contractHist, {
      id: dHistorical.id,
      reference: "DEC-HIST-2025-001",
      title: "Reprise historique",
      decisionDate: "2025-06-15",
      status: "ADOPTED",
    })

    // Une décision PENDING (sans quorum) est refusée pour le rattachement d'action
    await assert.rejects(
      () => b.requireAdoptedDecisionForAction(actor, dNoQuorumId),
      { status: 404 }
    )
  })
})
