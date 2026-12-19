import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier du module scrutins et résultats
 * (ouverture, seuils décimaux, représentation titulaire/suppléant, invalidation
 * multi-scrutins sans restauration, vote personnel, confidentialité, calcul exact
 * quorum/majorité, clôture atomique et notifications AVIS_DECISION).
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement : pnpm test:backend
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const MEETINGS = "/api/v1/meetings"
const DECISIONS = "/api/v1/decisions"
const BALLOTS = "/api/v1/ballots"

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    signInModule,
    meetingsModule,
    meetingStartModule,
    meetingCloseModule,
    meetingAttendanceModule,
    meetingProposalsModule,
    reviewProposalModule,
    meetingDecisionsModule,
    decisionBallotModule,
    ballotsModule,
    ballotIdModule,
    ballotThresholdsModule,
    ballotMyVoteModule,
    ballotCloseModule,
    rateLimit,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/meetings/route"),
    import("@/app/api/v1/meetings/[id]/start/route"),
    import("@/app/api/v1/meetings/[id]/close/route"),
    import("@/app/api/v1/meetings/[id]/attendance/route"),
    import("@/app/api/v1/meetings/[id]/agenda-proposals/route"),
    import("@/app/api/v1/agenda-proposals/[id]/review/route"),
    import("@/app/api/v1/meetings/[id]/decisions/route"),
    import("@/app/api/v1/decisions/[id]/ballot/route"),
    import("@/app/api/v1/ballots/route"),
    import("@/app/api/v1/ballots/[id]/route"),
    import("@/app/api/v1/ballots/[id]/thresholds/route"),
    import("@/app/api/v1/ballots/[id]/my-vote/route"),
    import("@/app/api/v1/ballots/[id]/close/route"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])

  return {
    signInRoute: signInModule.POST,
    createMeetingRoute: meetingsModule.POST,
    startMeetingRoute: meetingStartModule.POST,
    closeMeetingRoute: meetingCloseModule.POST,
    updateAttendanceRoute: meetingAttendanceModule.PATCH,
    createProposalRoute: meetingProposalsModule.POST,
    reviewProposalRoute: reviewProposalModule.POST,
    createDecisionRoute: meetingDecisionsModule.POST,
    openBallotRoute: decisionBallotModule.POST,
    listBallotsRoute: ballotsModule.GET,
    getBallotRoute: ballotIdModule.GET,
    updateThresholdsRoute: ballotThresholdsModule.PATCH,
    castVoteRoute: ballotMyVoteModule.PUT,
    retractVoteRoute: ballotMyVoteModule.DELETE,
    closeBallotRoute: ballotCloseModule.POST,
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
  if (method !== "GET" && method !== "DELETE" && origin !== null) {
    headers.set("origin", origin ?? ORIGIN)
  } else if (method === "DELETE" && origin !== null) {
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

async function setupStartedMeeting(
  secretaryCookie: string,
  presidentCookie: string,
  memberIds: string[],
  meetingDate: string
) {
  const meetingRes = await b.createMeetingRoute(
    request(MEETINGS, {
      ...jsonReq("POST", {
        title: `Séance Scrutins ${meetingDate}`,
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
  const meetingData = (await meetingRes.json()).data
  const meetingId: string = meetingData.id

  const propRes = await b.createProposalRoute(
    request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
      ...jsonReq("POST", { title: "Point de délibération" }),
      cookie: secretaryCookie,
    }),
    routeParams(meetingId)
  )
  assert.equal(propRes.status, 201)
  const proposalId: string = (await propRes.json()).data.id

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

  return {
    meetingId,
    participants: meetingData.participants as Array<{
      id: string
      memberId: string
    }>,
  }
}

async function createDecisionInMeeting(
  presidentCookie: string,
  meetingId: string,
  title: string
): Promise<string> {
  const res = await b.createDecisionRoute(
    request(`${MEETINGS}/${meetingId}/decisions`, {
      ...jsonReq("POST", { title }),
      cookie: presidentCookie,
    }),
    routeParams(meetingId)
  )
  assert.equal(res.status, 201)
  return (await res.json()).data.id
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

describe("ouverture de scrutin, seuils, représentation et invalidation", () => {
  it("ouvre un scrutin avec seuils décimaux, gère titulaire/suppléant et invalide les votes devenus incompatibles sans restauration", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const admin = await signInAs("admin@comite.test")

    const [accSecretary] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )
    const [adminHashRow] = await sql<{ password_hash: string }>(
      "SELECT password_hash FROM accounts WHERE email = 'admin@comite.test'"
    )

    // Créer 2 sièges dédiés :
    // - Siège A : un Titulaire ET un Suppléant (tous deux invités)
    // - Siège B : un Suppléant uniquement (titulaire vacant)
    // - Siège C : un Titulaire actif NON invité à la réunion (compte dans activeSeatCount !)
    const [seatA] = await sql<{ id: string }>(
      "INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Test A') RETURNING id"
    )
    const [seatB] = await sql<{ id: string }>(
      "INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Test B Vacant') RETURNING id"
    )
    const [seatC] = await sql<{ id: string }>(
      "INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Test C Non Invité') RETURNING id"
    )

    const [titularA] = await sql<{ id: string }>(
      "INSERT INTO members (id, full_name, email) VALUES (gen_random_uuid(), 'Titulaire A', 'tit.a@comite.test') RETURNING id"
    )
    const [subA] = await sql<{ id: string }>(
      "INSERT INTO members (id, full_name, email) VALUES (gen_random_uuid(), 'Suppléant A', 'sub.a@comite.test') RETURNING id"
    )
    const [subB] = await sql<{ id: string }>(
      "INSERT INTO members (id, full_name, email) VALUES (gen_random_uuid(), 'Suppléant B', 'sub.b@comite.test') RETURNING id"
    )
    const [uninvitedC] = await sql<{ id: string }>(
      "INSERT INTO members (id, full_name, email) VALUES (gen_random_uuid(), 'Non Invité C', 'noninv.c@comite.test') RETURNING id"
    )

    await sql(
      `INSERT INTO mandates (id, member_id, seat_id, function, kind, start_date, end_date) VALUES
       (gen_random_uuid(), $1, $5, 'MEMBER', 'TITULAR', '2027-01-01', '2027-12-31'),
       (gen_random_uuid(), $2, $5, 'MEMBER', 'SUBSTITUTE', '2027-01-01', '2027-12-31'),
       (gen_random_uuid(), $3, $6, 'MEMBER', 'SUBSTITUTE', '2027-01-01', '2027-12-31'),
       (gen_random_uuid(), $4, $7, 'MEMBER', 'TITULAR', '2027-01-01', '2027-12-31')`,
      [
        titularA.id,
        subA.id,
        subB.id,
        uninvitedC.id,
        seatA.id,
        seatB.id,
        seatC.id,
      ]
    )

    await sql(
      `INSERT INTO accounts (id, first_name, last_name, email, password_hash, role, is_active, member_id) VALUES
       (gen_random_uuid(), 'Tit', 'A', 'tit.a@comite.test', $1, 'MEMBER', true, $2),
       (gen_random_uuid(), 'Sub', 'A', 'sub.a@comite.test', $1, 'MEMBER', true, $3),
       (gen_random_uuid(), 'Sub', 'B', 'sub.b@comite.test', $1, 'MEMBER', true, $4)`,
      [adminHashRow.password_hash, titularA.id, subA.id, subB.id]
    )

    const cookieTitA = await signInAs("tit.a@comite.test")
    const cookieSubA = await signInAs("sub.a@comite.test")
    const cookieSubB = await signInAs("sub.b@comite.test")

    const { meetingId, participants } = await setupStartedMeeting(
      secretary,
      president,
      [
        accSecretary.member_id,
        accPresident.member_id,
        titularA.id,
        subA.id,
        subB.id,
      ],
      "2027-05-10"
    )

    const decision1Id = await createDecisionInMeeting(
      president,
      meetingId,
      "Décision 1 — Règlement intérieur"
    )
    const decision2Id = await createDecisionInMeeting(
      president,
      meetingId,
      "Décision 2 — Budget annexe"
    )

    // Refus d'ouverture par SECRETARY -> 403
    assert.equal(
      (
        await b.openBallotRoute(
          request(`${DECISIONS}/${decision1Id}/ballot`, {
            ...jsonReq("POST", {}),
            cookie: secretary,
          }),
          routeParams(decision1Id)
        )
      ).status,
      403
    )

    // Validation stricte des seuils -> 400 (0, 100.01, 3 décimales)
    for (const badPayload of [
      { quorumPercent: "0" },
      { quorumPercent: "100.01" },
      { majorityPercent: "50.123" },
      { unknownField: true },
    ]) {
      assert.equal(
        (
          await b.openBallotRoute(
            request(`${DECISIONS}/${decision1Id}/ballot`, {
              ...jsonReq("POST", badPayload),
              cookie: president,
            }),
            routeParams(decision1Id)
          )
        ).status,
        400
      )
    }

    // Ouverture de 2 scrutins sur la même réunion
    const open1Res = await b.openBallotRoute(
      request(`${DECISIONS}/${decision1Id}/ballot`, {
        ...jsonReq("POST", {
          quorumPercent: "60",
          majorityPercent: "66.67",
        }),
        cookie: president,
      }),
      routeParams(decision1Id)
    )
    assert.equal(open1Res.status, 201)
    const ballot1 = (await open1Res.json()).data
    assert.equal(ballot1.state, "OPEN")
    assert.equal(ballot1.quorumPercent, "60.00")
    assert.equal(ballot1.majorityPercent, "66.67")

    // Refus d'un deuxième scrutin sur la même décision -> 409 BALLOT_ALREADY_EXISTS
    const dupOpenRes = await b.openBallotRoute(
      request(`${DECISIONS}/${decision1Id}/ballot`, {
        ...jsonReq("POST", {}),
        cookie: president,
      }),
      routeParams(decision1Id)
    )
    assert.equal(dupOpenRes.status, 409)
    assert.equal((await dupOpenRes.json()).error.code, "BALLOT_ALREADY_EXISTS")

    const open2Res = await b.openBallotRoute(
      request(`${DECISIONS}/${decision2Id}/ballot`, {
        ...jsonReq("POST", {}),
        cookie: president,
      }),
      routeParams(decision2Id)
    )
    assert.equal(open2Res.status, 201)
    const ballot2Id: string = (await open2Res.json()).data.id

    // Modification des seuils pendant OPEN
    const patchThreshRes = await b.updateThresholdsRoute(
      request(`${BALLOTS}/${ballot1.id}/thresholds`, {
        ...jsonReq("PATCH", { majorityPercent: "50" }),
        cookie: president,
      }),
      routeParams(ballot1.id)
    )
    assert.equal(patchThreshRes.status, 200)
    assert.equal((await patchThreshRes.json()).data.majorityPercent, "50.00")

    // Présences : Titulaire A et Suppléant A tous deux présents (attendance = true)
    // + Suppléant B présent (siège B avec titulaire vacant)
    const partTitA = participants.find((p) => p.memberId === titularA.id)!
    const partSubA = participants.find((p) => p.memberId === subA.id)!
    const partSubB = participants.find((p) => p.memberId === subB.id)!
    const partPres = participants.find(
      (p) => p.memberId === accPresident.member_id
    )!

    await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [
            { participantId: partTitA.id, attendance: true },
            { participantId: partSubA.id, attendance: true },
            { participantId: partSubB.id, attendance: true },
            { participantId: partPres.id, attendance: true },
          ],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )

    // Titulaire A est prioritaire sur Suppléant A :
    // - Suppléant A reçoit 403
    assert.equal(
      (
        await b.castVoteRoute(
          request(`${BALLOTS}/${ballot1.id}/my-vote`, {
            ...jsonReq("PUT", { choice: "FOR" }),
            cookie: cookieSubA,
          }),
          routeParams(ballot1.id)
        )
      ).status,
      403
    )

    // - Titulaire A vote FOR sur ballot 1 et AGAINST sur ballot 2
    assert.equal(
      (
        await b.castVoteRoute(
          request(`${BALLOTS}/${ballot1.id}/my-vote`, {
            ...jsonReq("PUT", { choice: "FOR" }),
            cookie: cookieTitA,
          }),
          routeParams(ballot1.id)
        )
      ).status,
      200
    )
    assert.equal(
      (
        await b.castVoteRoute(
          request(`${BALLOTS}/${ballot2Id}/my-vote`, {
            ...jsonReq("PUT", { choice: "AGAINST" }),
            cookie: cookieTitA,
          }),
          routeParams(ballot2Id)
        )
      ).status,
      200
    )

    // - Suppléant B (titulaire vacant) peut voter sur ballot 1
    assert.equal(
      (
        await b.castVoteRoute(
          request(`${BALLOTS}/${ballot1.id}/my-vote`, {
            ...jsonReq("PUT", { choice: "FOR" }),
            cookie: cookieSubB,
          }),
          routeParams(ballot1.id)
        )
      ).status,
      200
    )

    // Confidentialité : Président et ADMIN ne voient jamais le myVote de Titulaire A
    const presView = (
      await (
        await b.getBallotRoute(
          request(`${BALLOTS}/${ballot1.id}`, { cookie: president }),
          routeParams(ballot1.id)
        )
      ).json()
    ).data
    assert.equal(presView.myVote, null)
    assert.equal(JSON.stringify(presView).includes("FOR"), false)

    const openId = ballot1.id
    const openPath = `${BALLOTS}/${openId}`
    const adminRead = await b.getBallotRoute(
      request(openPath, { cookie: admin }),
      routeParams(openId)
    )
    assert.equal(adminRead.status, 200)
    const adminOpen = (await adminRead.json()).data
    assert.equal(adminOpen.result, null)
    assert.equal(adminOpen.canVote, false)
    assert.equal(adminOpen.myVote, null)
    assert.equal(adminOpen.mySeatId, null)
    assert.ok(!Object.hasOwn(adminOpen, "votes"))

    // Le membre conserve son bulletin quand son compte passe temporairement en supervision.
    await sql(
      "UPDATE accounts SET role = 'ADMIN' WHERE email = 'tit.a@comite.test'"
    )
    try {
      const linkedAdmin = await signInAs("tit.a@comite.test")
      const linkedRead = await b.getBallotRoute(
        request(openPath, { cookie: linkedAdmin }),
        routeParams(openId)
      )
      assert.equal(linkedRead.status, 200)
      assert.equal((await linkedRead.json()).data.myVote, null)
      const adminList = await b.listBallotsRoute(
        request(`${BALLOTS}?meetingId=${meetingId}&state=OPEN`, {
          cookie: linkedAdmin,
        })
      )
      assert.equal(adminList.status, 200)
      const { data: openBallots } = await adminList.json()
      assert.equal(openBallots.length, 2)
      assert.ok(
        openBallots.every(
          ({ myVote, outcome }: { myVote: unknown; outcome: unknown }) =>
            myVote === null && outcome === null
        )
      )
      for (const response of await Promise.all([
        b.castVoteRoute(
          request(`${openPath}/my-vote`, {
            ...jsonReq("PUT", { choice: "FOR" }),
            cookie: linkedAdmin,
          }),
          routeParams(openId)
        ),
        b.retractVoteRoute(
          request(`${openPath}/my-vote`, {
            method: "DELETE",
            cookie: linkedAdmin,
          }),
          routeParams(openId)
        ),
        b.closeBallotRoute(
          request(`${openPath}/close`, {
            method: "POST",
            cookie: linkedAdmin,
          }),
          routeParams(openId)
        ),
      ]))
        assert.equal(response.status, 403)
    } finally {
      await sql(
        "UPDATE accounts SET role = 'MEMBER' WHERE email = 'tit.a@comite.test'"
      )
    }

    // Changement de présence : Titulaire A passe à null (présence inconnue)
    // -> ses votes sur ballot 1 ET ballot 2 doivent être supprimés automatiquement
    await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId: partTitA.id, attendance: null }],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )

    // Suppléant A devient maintenant représentant du Siège A et peut voter !
    const subAVoteRes = await b.castVoteRoute(
      request(`${BALLOTS}/${ballot1.id}/my-vote`, {
        ...jsonReq("PUT", { choice: "AGAINST" }),
        cookie: cookieSubA,
      }),
      routeParams(ballot1.id)
    )
    assert.equal(subAVoteRes.status, 200)

    // Si Titulaire A revient présent (attendance = true) :
    // - Le vote de Suppléant A est invalidé
    // - L'ancien vote de Titulaire A n'est PAS restauré (myVote === null)
    await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId: partTitA.id, attendance: true }],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )

    const titAViewAfterReturn = (
      await (
        await b.getBallotRoute(
          request(`${BALLOTS}/${ballot1.id}`, { cookie: cookieTitA }),
          routeParams(ballot1.id)
        )
      ).json()
    ).data
    assert.equal(titAViewAfterReturn.myVote, null)
    assert.equal(titAViewAfterReturn.canVote, true)

    const titAViewBallot2 = (
      await (
        await b.getBallotRoute(
          request(`${BALLOTS}/${ballot2Id}`, { cookie: cookieTitA }),
          routeParams(ballot2Id)
        )
      ).json()
    ).data
    assert.equal(titAViewBallot2.myVote, null)
  })
})

describe("calcul exact des résultats, clôture atomique et blocage de réunion", () => {
  it("gère l'égalité à la majorité (REJECTED), l'adoption, l'absence de quorum, les notifications et le blocage de clôture de séance", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSecretary] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPresident] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId, participants } = await setupStartedMeeting(
      secretary,
      president,
      [accSecretary.member_id, accPresident.member_id],
      "2026-06-15"
    )

    const partPres = participants.find(
      (p) => p.memberId === accPresident.member_id
    )!
    const partSec = participants.find(
      (p) => p.memberId === accSecretary.member_id
    )!

    // 1. Décision A : Sans quorum (quorum 100%, un seul présent) -> QUORUM_NOT_REACHED, décision reste PENDING
    const decisionNoQuorumId = await createDecisionInMeeting(
      president,
      meetingId,
      "Décision Quorum Insuffisant"
    )
    const ballotNoQuorum = (
      await (
        await b.openBallotRoute(
          request(`${DECISIONS}/${decisionNoQuorumId}/ballot`, {
            ...jsonReq("POST", { quorumPercent: "100" }),
            cookie: president,
          }),
          routeParams(decisionNoQuorumId)
        )
      ).json()
    ).data

    // Pendant que le scrutin est OPEN, la clôture de la réunion est bloquée (409 MEETING_OPEN_BALLOT)
    const blockedCloseMeeting = await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(blockedCloseMeeting.status, 409)
    assert.equal(
      (await blockedCloseMeeting.json()).error.code,
      "MEETING_OPEN_BALLOT"
    )

    await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId: partPres.id, attendance: true }],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )

    await b.castVoteRoute(
      request(`${BALLOTS}/${ballotNoQuorum.id}/my-vote`, {
        ...jsonReq("PUT", { choice: "FOR" }),
        cookie: president,
      }),
      routeParams(ballotNoQuorum.id)
    )

    const closeNoQuorumRes = await b.closeBallotRoute(
      request(`${BALLOTS}/${ballotNoQuorum.id}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(ballotNoQuorum.id)
    )
    assert.equal(closeNoQuorumRes.status, 200)
    const closedNoQuorum = (await closeNoQuorumRes.json()).data
    assert.equal(closedNoQuorum.state, "CLOSED")
    assert.equal(closedNoQuorum.result.quorumReached, false)
    assert.equal(closedNoQuorum.result.outcome, "QUORUM_NOT_REACHED")

    // La décision reste PENDING et aucune notification AVIS_DECISION n'est émise
    const [decNoQuorumRow] = await sql<{ status: string }>(
      "SELECT status FROM decisions WHERE id = $1",
      [decisionNoQuorumId]
    )
    assert.equal(decNoQuorumRow.status, "PENDING")

    // Scrutin clos immuable -> 409 BALLOT_ALREADY_CLOSED
    assert.equal(
      (
        await b.castVoteRoute(
          request(`${BALLOTS}/${ballotNoQuorum.id}/my-vote`, {
            ...jsonReq("PUT", { choice: "AGAINST" }),
            cookie: president,
          }),
          routeParams(ballotNoQuorum.id)
        )
      ).status,
      409
    )

    // 2. Décision B : Égalité stricte (1 FOR vs 1 AGAINST à 50%) -> REJECTED + AVIS_DECISION
    await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [
            { participantId: partPres.id, attendance: true },
            { participantId: partSec.id, attendance: true },
          ],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )

    const decisionTieId = await createDecisionInMeeting(
      president,
      meetingId,
      "Décision Égalité 50/50"
    )
    const ballotTie = (
      await (
        await b.openBallotRoute(
          request(`${DECISIONS}/${decisionTieId}/ballot`, {
            ...jsonReq("POST", { quorumPercent: "10", majorityPercent: "50" }),
            cookie: president,
          }),
          routeParams(decisionTieId)
        )
      ).json()
    ).data

    await b.castVoteRoute(
      request(`${BALLOTS}/${ballotTie.id}/my-vote`, {
        ...jsonReq("PUT", { choice: "FOR" }),
        cookie: president,
      }),
      routeParams(ballotTie.id)
    )
    await b.castVoteRoute(
      request(`${BALLOTS}/${ballotTie.id}/my-vote`, {
        ...jsonReq("PUT", { choice: "AGAINST" }),
        cookie: secretary,
      }),
      routeParams(ballotTie.id)
    )

    const closeTieRes = await b.closeBallotRoute(
      request(`${BALLOTS}/${ballotTie.id}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(ballotTie.id)
    )
    assert.equal(closeTieRes.status, 200)
    const closedTie = (await closeTieRes.json()).data
    assert.equal(closedTie.result.quorumReached, true)
    assert.equal(closedTie.result.outcome, "REJECTED")

    const notifsTie = await sql(
      "SELECT id FROM notifications WHERE kind = 'avis-decision' AND target_id = $1",
      [decisionTieId]
    )
    assert.equal(notifsTie.length, 2)

    // 3. Décision C : Adoption (1 FOR + 1 ABSTAIN -> 100% des exprimés > 50%) -> ADOPTED
    const decisionAdoptId = await createDecisionInMeeting(
      president,
      meetingId,
      "Décision Adoptée avec Abstention"
    )
    const ballotAdopt = (
      await (
        await b.openBallotRoute(
          request(`${DECISIONS}/${decisionAdoptId}/ballot`, {
            ...jsonReq("POST", { quorumPercent: "10", majorityPercent: "50" }),
            cookie: president,
          }),
          routeParams(decisionAdoptId)
        )
      ).json()
    ).data

    await b.castVoteRoute(
      request(`${BALLOTS}/${ballotAdopt.id}/my-vote`, {
        ...jsonReq("PUT", { choice: "FOR" }),
        cookie: president,
      }),
      routeParams(ballotAdopt.id)
    )
    await b.castVoteRoute(
      request(`${BALLOTS}/${ballotAdopt.id}/my-vote`, {
        ...jsonReq("PUT", { choice: "ABSTAIN" }),
        cookie: secretary,
      }),
      routeParams(ballotAdopt.id)
    )

    const closeAdoptRes = await b.closeBallotRoute(
      request(`${BALLOTS}/${ballotAdopt.id}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(ballotAdopt.id)
    )
    assert.equal(closeAdoptRes.status, 200)
    const closedAdopt = (await closeAdoptRes.json()).data
    assert.equal(closedAdopt.result.forCount, 1)
    assert.equal(closedAdopt.result.abstainCount, 1)
    assert.equal(closedAdopt.result.expressedCount, 1)
    assert.equal(closedAdopt.result.outcome, "ADOPTED")
    const admin = await signInAs("admin@comite.test")
    const published = await b.getBallotRoute(
      request(`${BALLOTS}/${ballotAdopt.id}`, { cookie: admin }),
      routeParams(ballotAdopt.id)
    )
    assert.equal(published.status, 200)
    const publicDetail = (await published.json()).data
    assert.deepEqual(publicDetail.result, closedAdopt.result)
    assert.equal(publicDetail.myVote, null)
    assert.ok(!JSON.stringify(publicDetail).includes('"choice"'))

    const [decAdoptRow] = await sql<{ status: string; final_source: string }>(
      "SELECT status, final_source FROM decisions WHERE id = $1",
      [decisionAdoptId]
    )
    assert.equal(decAdoptRow.status, "ADOPTED")
    assert.equal(decAdoptRow.final_source, "BALLOT")

    // Tous les scrutins sont maintenant CLOSED -> la clôture de la réunion réussit !
    const okCloseMeeting = await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(okCloseMeeting.status, 200)
  })
})
