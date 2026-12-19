import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier des modules Procès-verbaux (minutes)
 * et Archives (archives) — 12 tests.
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement ciblé : pnpm exec tsx --test backend/tests/minutes-archives.test.ts
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const MEETINGS = "/api/v1/meetings"
const MINUTES = "/api/v1/minutes"
const DECISIONS = "/api/v1/decisions"
const DOCUMENTS = "/api/v1/documents"
const ARCHIVES = "/api/v1/archives"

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
    meetingMinutesModule,
    minutesModule,
    minutesIdModule,
    minutesSubmitModule,
    minutesReturnModule,
    minutesSignModule,
    minutesArchiveModule,
    decisionArchiveModule,
    documentArchiveModule,
    archivesModule,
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
    import("@/app/api/v1/meetings/[id]/minutes/route"),
    import("@/app/api/v1/minutes/route"),
    import("@/app/api/v1/minutes/[id]/route"),
    import("@/app/api/v1/minutes/[id]/submit/route"),
    import("@/app/api/v1/minutes/[id]/return/route"),
    import("@/app/api/v1/minutes/[id]/sign/route"),
    import("@/app/api/v1/minutes/[id]/archive/route"),
    import("@/app/api/v1/decisions/[id]/archive/route"),
    import("@/app/api/v1/documents/[id]/archive/route"),
    import("@/app/api/v1/archives/route"),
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
    createMinutesRoute: meetingMinutesModule.POST,
    listMinutesRoute: minutesModule.GET,
    getMinutesRoute: minutesIdModule.GET,
    updateMinutesRoute: minutesIdModule.PATCH,
    submitMinutesRoute: minutesSubmitModule.POST,
    returnMinutesRoute: minutesReturnModule.POST,
    signMinutesRoute: minutesSignModule.POST,
    archiveMinutesRoute: minutesArchiveModule.POST,
    archiveDecisionRoute: decisionArchiveModule.POST,
    archiveDocumentRoute: documentArchiveModule.POST,
    listArchivesRoute: archivesModule.GET,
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

async function setupMeeting(
  secretaryCookie: string,
  presidentCookie: string,
  memberIds: string[],
  meetingDate: string,
  options: { start?: boolean; close?: boolean; markPresent?: boolean } = {}
) {
  const res = await b.createMeetingRoute(
    request(MEETINGS, {
      ...jsonReq("POST", {
        title: `Séance PV ${meetingDate}`,
        meetingDate,
        startTime: "09:00",
        endTime: "12:00",
        location: "Salle du Conseil",
        memberIds,
      }),
      cookie: secretaryCookie,
    })
  )
  assert.equal(res.status, 201)
  const data = (await res.json()).data
  const meetingId: string = data.id
  const participants = data.participants as Array<{
    id: string
    memberId: string
  }>

  const propRes = await b.createProposalRoute(
    request(`${MEETINGS}/${meetingId}/agenda-proposals`, {
      ...jsonReq("POST", { title: "Point officiel pour PV" }),
      cookie: secretaryCookie,
    }),
    routeParams(meetingId)
  )
  assert.equal(propRes.status, 201)
  const proposalId: string = (await propRes.json()).data.id

  await b.reviewProposalRoute(
    request(`/api/v1/agenda-proposals/${proposalId}/review`, {
      ...jsonReq("POST", { decision: "APPROVED" }),
      cookie: presidentCookie,
    }),
    routeParams(proposalId)
  )

  if (options.start || options.close) {
    const startRes = await b.startMeetingRoute(
      request(`${MEETINGS}/${meetingId}/start`, {
        method: "POST",
        cookie: presidentCookie,
      }),
      routeParams(meetingId)
    )
    assert.equal(startRes.status, 200)

    if (options.markPresent && participants.length > 0) {
      await b.updateAttendanceRoute(
        request(`${MEETINGS}/${meetingId}/attendance`, {
          ...jsonReq("PATCH", {
            entries: [{ participantId: participants[0].id, attendance: true }],
          }),
          cookie: secretaryCookie,
        }),
        routeParams(meetingId)
      )
    }
  }

  if (options.close) {
    const closeRes = await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: presidentCookie,
      }),
      routeParams(meetingId)
    )
    assert.equal(closeRes.status, 200)
  }

  return { meetingId, participants }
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

describe("procès-verbaux : droits, création, édition et unicité", () => {
  it("1. autorise SECRETARY à créer/éditer un PV en séance IN_PROGRESS et refuse les autres rôles (403)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const member = await signInAs("membre@comite.test")
    const archivist = await signInAs("archives@comite.test")
    const admin = await signInAs("admin@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-01",
      { start: true }
    )

    // Refus 403 pour tous sauf SECRETARY
    for (const cookie of [president, member, archivist, admin]) {
      const res = await b.createMinutesRoute(
        request(`${MEETINGS}/${meetingId}/minutes`, {
          ...jsonReq("POST", { summary: "Interdit" }),
          cookie,
        }),
        routeParams(meetingId)
      )
      assert.equal(res.status, 403)
    }

    // Création nominale par SECRETARY -> 201 DRAFT v1
    const createRes = await b.createMinutesRoute(
      request(`${MEETINGS}/${meetingId}/minutes`, {
        ...jsonReq("POST", {
          summary: "Brouillon initial",
          nextSteps: "À compléter",
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(createRes.status, 201)
    const pv = (await createRes.json()).data
    assert.equal(pv.status, "DRAFT")
    assert.equal(pv.version, 1)
    assert.match(pv.reference, /^PV-2026-\d{4}$/)
    assert.equal(pv.officialSnapshot, null)
    assert.equal(pv.draftPreview.meeting.status, "IN_PROGRESS")
    assert.deepEqual(
      new Set(
        pv.draftPreview.participants.map(
          ({ memberId }: { memberId: string }) => memberId
        )
      ),
      new Set([accSec.member_id, accPres.member_id])
    )

    // Édition partielle du brouillon
    const patchRes = await b.updateMinutesRoute(
      request(`${MINUTES}/${pv.id}`, {
        ...jsonReq("PATCH", { summary: "Brouillon enrichi" }),
        cookie: secretary,
      }),
      routeParams(pv.id)
    )
    assert.equal(patchRes.status, 200)
    assert.equal((await patchRes.json()).data.summary, "Brouillon enrichi")
  })

  it("2. refuse un PV sur une réunion PLANNED (409) et refuse un deuxième PV sur la même réunion (409 MINUTES_ALREADY_EXISTS)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId: plannedId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-05"
    )

    const resPlanned = await b.createMinutesRoute(
      request(`${MEETINGS}/${plannedId}/minutes`, {
        ...jsonReq("POST", { summary: "Trop tôt" }),
        cookie: secretary,
      }),
      routeParams(plannedId)
    )
    assert.equal(resPlanned.status, 409)
    assert.equal((await resPlanned.json()).error.code, "MINUTES_STATE_CONFLICT")

    const { meetingId: closedId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-06",
      { start: true, close: true, markPresent: true }
    )

    assert.equal(
      (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${closedId}/minutes`, {
            ...jsonReq("POST", { summary: "Premier PV" }),
            cookie: secretary,
          }),
          routeParams(closedId)
        )
      ).status,
      201
    )

    const dupRes = await b.createMinutesRoute(
      request(`${MEETINGS}/${closedId}/minutes`, {
        ...jsonReq("POST", { summary: "Deuxième PV" }),
        cookie: secretary,
      }),
      routeParams(closedId)
    )
    assert.equal(dupRes.status, 409)
    assert.equal((await dupRes.json()).error.code, "MINUTES_ALREADY_EXISTS")
  })

  it("3. ouvre la lecture des PV DRAFT et TO_SIGN à ADMIN sans autoriser leur modification", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const member = await signInAs("membre@comite.test")
    const archivist = await signInAs("archives@comite.test")
    const admin = await signInAs("admin@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )
    const [accMem] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id, accMem.member_id],
      "2026-10-08",
      { close: true, markPresent: true }
    )

    const pv = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${meetingId}/minutes`, {
            ...jsonReq("POST", { summary: "Confidentiel" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data

    // PRESIDENT et SECRETARY peuvent lire DRAFT
    assert.equal(
      (
        await b.getMinutesRoute(
          request(`${MINUTES}/${pv.id}`, { cookie: secretary }),
          routeParams(pv.id)
        )
      ).status,
      200
    )
    assert.equal(
      (
        await b.getMinutesRoute(
          request(`${MINUTES}/${pv.id}`, { cookie: president }),
          routeParams(pv.id)
        )
      ).status,
      200
    )

    const path = `${MINUTES}/${pv.id}`
    for (const status of ["DRAFT", "TO_SIGN"]) {
      const read = await b.getMinutesRoute(
        request(path, { cookie: admin }),
        routeParams(pv.id)
      )
      assert.equal(read.status, 200)
      assert.equal((await read.json()).data.status, status)
      assert.equal(
        (
          await b.updateMinutesRoute(
            request(path, {
              ...jsonReq("PATCH", { summary: "Interdit" }),
              cookie: admin,
            }),
            routeParams(pv.id)
          )
        ).status,
        403
      )
      for (const cookie of [member, archivist]) {
        assert.equal(
          (
            await b.getMinutesRoute(
              request(path, { cookie }),
              routeParams(pv.id)
            )
          ).status,
          404
        )
      }
      if (status === "DRAFT") {
        assert.equal(
          (
            await b.submitMinutesRoute(
              request(`${path}/submit`, {
                method: "POST",
                cookie: secretary,
              }),
              routeParams(pv.id)
            )
          ).status,
          200
        )
      }
    }
    assert.equal(
      (
        await b.signMinutesRoute(
          request(`${path}/sign`, {
            ...jsonReq("POST", { expectedVersion: pv.version + 1 }),
            cookie: admin,
          }),
          routeParams(pv.id)
        )
      ).status,
      403
    )
  })
})

describe("soumission, retour, resoumission, signature et concurrence", () => {
  it("4. refuse la soumission sans résumé non blanc ou sans participant présent (422 MINUTES_SUBMISSION_REQUIREMENTS)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    // Réunion clôturée sans présent
    const { meetingId: noPresentId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-12",
      { start: true, close: true, markPresent: false }
    )

    const pvNoPresent = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${noPresentId}/minutes`, {
            ...jsonReq("POST", { summary: "   " }),
            cookie: secretary,
          }),
          routeParams(noPresentId)
        )
      ).json()
    ).data

    // Résumé blanc -> 422
    const blankRes = await b.submitMinutesRoute(
      request(`${MINUTES}/${pvNoPresent.id}/submit`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(pvNoPresent.id)
    )
    assert.equal(blankRes.status, 422)
    assert.equal(
      (await blankRes.json()).error.code,
      "MINUTES_SUBMISSION_REQUIREMENTS"
    )

    // Ajouter un résumé mais toujours 0 présent -> 422
    await b.updateMinutesRoute(
      request(`${MINUTES}/${pvNoPresent.id}`, {
        ...jsonReq("PATCH", { summary: "Résumé valide" }),
        cookie: secretary,
      }),
      routeParams(pvNoPresent.id)
    )

    const zeroPresentRes = await b.submitMinutesRoute(
      request(`${MINUTES}/${pvNoPresent.id}/submit`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(pvNoPresent.id)
    )
    assert.equal(zeroPresentRes.status, 422)
    assert.equal(
      (await zeroPresentRes.json()).error.code,
      "MINUTES_SUBMISSION_REQUIREMENTS"
    )
  })

  it("5. gère le cycle complet soumission -> retour pour correction -> resoumission -> notifications PV_SIGNATURE / PV_CORRECTION", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-14",
      { start: true, close: true, markPresent: true }
    )

    const pv = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${meetingId}/minutes`, {
            ...jsonReq("POST", { summary: "Résumé v1" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data

    // Soumission v1 -> v2 (TO_SIGN) + officialSnapshot + notif PV_SIGNATURE
    const submit1 = await b.submitMinutesRoute(
      request(`${MINUTES}/${pv.id}/submit`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(pv.id)
    )
    assert.equal(submit1.status, 200)
    const pvSubmitted1 = (await submit1.json()).data
    assert.equal(pvSubmitted1.status, "TO_SIGN")
    assert.equal(pvSubmitted1.version, 2)
    assert.ok(pvSubmitted1.officialSnapshot)

    const notifSig = await sql(
      "SELECT id FROM notifications WHERE kind = 'pv-signature' AND target_id = $1",
      [pv.id]
    )
    assert.equal(notifSig.length, 1)

    // Retour par PRESIDENT -> DRAFT + correctionNote + returnedAt + notif PV_CORRECTION
    const returnRes = await b.returnMinutesRoute(
      request(`${MINUTES}/${pv.id}/return`, {
        ...jsonReq("POST", { correctionNote: "Préciser le point 2" }),
        cookie: president,
      }),
      routeParams(pv.id)
    )
    assert.equal(returnRes.status, 200)
    const pvReturned = (await returnRes.json()).data
    assert.equal(pvReturned.status, "DRAFT")
    assert.equal(pvReturned.correctionNote, "Préciser le point 2")
    assert.ok(pvReturned.returnedAt)

    const notifCorr = await sql(
      "SELECT id FROM notifications WHERE kind = 'pv-correction' AND target_id = $1",
      [pv.id]
    )
    assert.equal(notifCorr.length, 1)

    // Resoumission -> v3 (TO_SIGN)
    await b.updateMinutesRoute(
      request(`${MINUTES}/${pv.id}`, {
        ...jsonReq("PATCH", { summary: "Résumé v2 corrigé" }),
        cookie: secretary,
      }),
      routeParams(pv.id)
    )
    const submit2 = await b.submitMinutesRoute(
      request(`${MINUTES}/${pv.id}/submit`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(pv.id)
    )
    assert.equal(submit2.status, 200)
    assert.equal((await submit2.json()).data.version, 3)
  })

  it("6. refuse une signature avec version périmée (409 MINUTES_VERSION_CONFLICT)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-18",
      { start: true, close: true, markPresent: true }
    )

    const pv = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${meetingId}/minutes`, {
            ...jsonReq("POST", { summary: "Résumé test version" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data

    await b.submitMinutesRoute(
      request(`${MINUTES}/${pv.id}/submit`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(pv.id)
    )

    // Version attendue 99 au lieu de 2
    const signRes = await b.signMinutesRoute(
      request(`${MINUTES}/${pv.id}/sign`, {
        ...jsonReq("POST", { expectedVersion: 99 }),
        cookie: president,
      }),
      routeParams(pv.id)
    )
    assert.equal(signRes.status, 409)
    assert.equal((await signRes.json()).error.code, "MINUTES_VERSION_CONFLICT")
  })

  it("7. signe atomiquement (PV SIGNED + réunion MINUTES_SIGNED) et émet PV_SIGNE et PV_ARCHIVES", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-20",
      { start: true, close: true, markPresent: true }
    )

    const pv = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${meetingId}/minutes`, {
            ...jsonReq("POST", { summary: "Résumé officiel" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data

    const submitted = (
      await (
        await b.submitMinutesRoute(
          request(`${MINUTES}/${pv.id}/submit`, {
            method: "POST",
            cookie: secretary,
          }),
          routeParams(pv.id)
        )
      ).json()
    ).data

    const signRes = await b.signMinutesRoute(
      request(`${MINUTES}/${pv.id}/sign`, {
        ...jsonReq("POST", { expectedVersion: submitted.version }),
        cookie: president,
      }),
      routeParams(pv.id)
    )
    assert.equal(signRes.status, 200)
    const signedPv = (await signRes.json()).data
    assert.equal(signedPv.status, "SIGNED")
    assert.ok(signedPv.signedAt)
    assert.ok(signedPv.signedByName)
    assert.equal(signedPv.meeting.status, "MINUTES_SIGNED")
    assert.equal(signedPv.draftPreview, null)
    assert.deepEqual(signedPv.officialSnapshot, submitted.officialSnapshot)
    assert.equal(signedPv.officialSnapshot.meeting.status, "CLOSED")
    assert.equal(
      signedPv.officialSnapshot.agenda[0].title,
      "Point officiel pour PV"
    )

    await sql(
      "UPDATE meetings SET title = 'Titre source remplace' WHERE id = $1",
      [meetingId]
    )
    const relisted = await b.listMinutesRoute(
      request(`${MINUTES}?meetingId=${meetingId}&q=Point+officiel`, {
        cookie: secretary,
      })
    )
    assert.equal(relisted.status, 200)
    const found = await relisted.json()
    assert.equal(found.page.total, 1)
    assert.equal(
      found.data[0].meeting.title,
      signedPv.officialSnapshot.meeting.title
    )
    const liveTitle = await b.listMinutesRoute(
      request(`${MINUTES}?meetingId=${meetingId}&q=Titre+source+remplace`, {
        cookie: secretary,
      })
    )
    assert.equal((await liveTitle.json()).page.total, 0)

    assert.equal(
      (
        await b.updateMinutesRoute(
          request(`${MINUTES}/${pv.id}`, {
            ...jsonReq("PATCH", { summary: "Modification interdite" }),
            cookie: secretary,
          }),
          routeParams(pv.id)
        )
      ).status,
      409
    )
    await assert.rejects(
      sql(
        "UPDATE meeting_minutes SET summary = 'Modification interdite' WHERE id = $1",
        [pv.id]
      ),
      { code: "23514" }
    )

    const notifSec = await sql(
      "SELECT id FROM notifications WHERE kind = 'pv-signe' AND target_id = $1",
      [pv.id]
    )
    const notifArch = await sql(
      "SELECT id FROM notifications WHERE kind = 'pv-archives' AND target_id = $1",
      [pv.id]
    )
    assert.equal(notifSec.length, 1)
    assert.equal(notifArch.length, 1)
  })

  it("8. sérialise deux signatures concurrentes : une seule réussit (200) et l'autre échoue (409)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-22",
      { start: true, close: true, markPresent: true }
    )

    const pv = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${meetingId}/minutes`, {
            ...jsonReq("POST", { summary: "Résumé concurrence" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data

    const submitted = (
      await (
        await b.submitMinutesRoute(
          request(`${MINUTES}/${pv.id}/submit`, {
            method: "POST",
            cookie: secretary,
          }),
          routeParams(pv.id)
        )
      ).json()
    ).data

    const [r1, r2] = await Promise.all([
      b.signMinutesRoute(
        request(`${MINUTES}/${pv.id}/sign`, {
          ...jsonReq("POST", { expectedVersion: submitted.version }),
          cookie: president,
        }),
        routeParams(pv.id)
      ),
      b.signMinutesRoute(
        request(`${MINUTES}/${pv.id}/sign`, {
          ...jsonReq("POST", { expectedVersion: submitted.version }),
          cookie: president,
        }),
        routeParams(pv.id)
      ),
    ])

    const statuses = [r1.status, r2.status].sort()
    assert.deepEqual(statuses, [200, 409])
  })
})

describe("archivage (PV, décisions, documents) et recherche unifiée", () => {
  it("9. archive un PV SIGNED par ARCHIVIST, refuse pour les autres rôles (403) et refuse un PV non signé (409 ARCHIVE_NOT_ELIGIBLE)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const archivist = await signInAs("archives@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-25",
      { start: true, close: true, markPresent: true }
    )

    const pv = (
      await (
        await b.createMinutesRoute(
          request(`${MEETINGS}/${meetingId}/minutes`, {
            ...jsonReq("POST", { summary: "PV à archiver" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data

    // Non signé -> 409 ARCHIVE_NOT_ELIGIBLE
    const notSignedRes = await b.archiveMinutesRoute(
      request(`${MINUTES}/${pv.id}/archive`, {
        method: "POST",
        cookie: archivist,
      }),
      routeParams(pv.id)
    )
    assert.equal(notSignedRes.status, 409)
    assert.equal((await notSignedRes.json()).error.code, "ARCHIVE_NOT_ELIGIBLE")

    // Soumettre et signer
    const submitted = (
      await (
        await b.submitMinutesRoute(
          request(`${MINUTES}/${pv.id}/submit`, {
            method: "POST",
            cookie: secretary,
          }),
          routeParams(pv.id)
        )
      ).json()
    ).data

    await b.signMinutesRoute(
      request(`${MINUTES}/${pv.id}/sign`, {
        ...jsonReq("POST", { expectedVersion: submitted.version }),
        cookie: president,
      }),
      routeParams(pv.id)
    )

    // Refus 403 pour PRESIDENT
    assert.equal(
      (
        await b.archiveMinutesRoute(
          request(`${MINUTES}/${pv.id}/archive`, {
            method: "POST",
            cookie: president,
          }),
          routeParams(pv.id)
        )
      ).status,
      403
    )

    // Archivage par ARCHIVIST -> 200 ARCHIVED
    const archRes = await b.archiveMinutesRoute(
      request(`${MINUTES}/${pv.id}/archive`, {
        method: "POST",
        cookie: archivist,
      }),
      routeParams(pv.id)
    )
    assert.equal(archRes.status, 200)
    const archivedPv = (await archRes.json()).data
    assert.equal(archivedPv.status, "ARCHIVED")
    assert.ok(archivedPv.archivedAt)
    assert.ok(archivedPv.archivedByName)
  })

  it("10. archive une décision ADOPTED de réunion CLOSED en conservant son statut, et refuse une décision PENDING (409)", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const archivist = await signInAs("archives@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-10-28",
      { start: true }
    )

    const decPendingId = (
      await (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "Décision en attente" }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    const decAdoptedId = (
      await (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "Décision adoptée à archiver" }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )

    await sql(
      "UPDATE decisions SET status = 'ADOPTED', final_source = 'HISTORICAL_IMPORT' WHERE id = $1",
      [decAdoptedId]
    )

    // Décision PENDING -> 409 ARCHIVE_NOT_ELIGIBLE
    assert.equal(
      (
        await b.archiveDecisionRoute(
          request(`${DECISIONS}/${decPendingId}/archive`, {
            method: "POST",
            cookie: archivist,
          }),
          routeParams(decPendingId)
        )
      ).status,
      409
    )

    // Décision ADOPTED sur réunion CLOSED -> 200 avec statut ADOPTED préservé
    const archRes = await b.archiveDecisionRoute(
      request(`${DECISIONS}/${decAdoptedId}/archive`, {
        method: "POST",
        cookie: archivist,
      }),
      routeParams(decAdoptedId)
    )
    assert.equal(archRes.status, 200)
    const archivedDec = (await archRes.json()).data
    assert.equal(archivedDec.status, "ADOPTED")
    assert.ok(archivedDec.archivedAt)
  })

  it("11. archive un document approuvé visible et refuse un brouillon ou un document hors périmètre", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const archivist = await signInAs("archives@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId: inProgressId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-11-01",
      { start: true }
    )

    const [docInProgress] = await sql<{ id: string }>(
      `INSERT INTO documents (id, meeting_id, reference, title, type, status, visibility)
       VALUES (gen_random_uuid(), $1, 'DOC-TEST-IP', 'Rapport en séance', 'REPORT', 'APPROVED', 'COMMITTEE')
       RETURNING id`,
      [inProgressId]
    )

    const [docDraft] = await sql<{ id: string }>(
      `INSERT INTO documents (id, reference, title, type, status, visibility)
       VALUES (gen_random_uuid(), 'DOC-TEST-DR', 'Brouillon rapport', 'REPORT', 'DRAFT', 'COMMITTEE')
       RETURNING id`
    )

    const [docReady] = await sql<{ id: string }>(
      `INSERT INTO documents (id, reference, title, type, status, visibility)
       VALUES (gen_random_uuid(), 'DOC-TEST-OK', 'Rapport approuvé autonome', 'MINUTES', 'APPROVED', 'COMMITTEE')
       RETURNING id`
    )

    // L’archiviste est extérieur à la réunion en cours.
    assert.equal(
      (
        await b.archiveDocumentRoute(
          request(`${DOCUMENTS}/${docInProgress.id}/archive`, {
            method: "POST",
            cookie: archivist,
          }),
          routeParams(docInProgress.id)
        )
      ).status,
      404
    )

    // Refus sur brouillon -> 409
    assert.equal(
      (
        await b.archiveDocumentRoute(
          request(`${DOCUMENTS}/${docDraft.id}/archive`, {
            method: "POST",
            cookie: archivist,
          }),
          routeParams(docDraft.id)
        )
      ).status,
      409
    )

    // Archivage nominal -> 200 ARCHIVED
    const archRes = await b.archiveDocumentRoute(
      request(`${DOCUMENTS}/${docReady.id}/archive`, {
        method: "POST",
        cookie: archivist,
      }),
      routeParams(docReady.id)
    )
    assert.equal(archRes.status, 200)
    assert.equal((await archRes.json()).data.status, "ARCHIVED")
  })

  it("12. agrège DOCUMENT, DECISION et MINUTES dans GET /api/v1/archives avec recherche insensible à la casse, accents et ponctuation", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")
    const archivist = await signInAs("archives@comite.test")

    const [accSec] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'secretaire@comite.test'"
    )
    const [accPres] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const { meetingId } = await setupMeeting(
      secretary,
      president,
      [accSec.member_id, accPres.member_id],
      "2026-11-05",
      { start: true }
    )

    const decId = (
      await (
        await b.createDecisionRoute(
          request(`${MEETINGS}/${meetingId}/decisions`, {
            ...jsonReq("POST", { title: "Délibération Énergie-Solaire !" }),
            cookie: president,
          }),
          routeParams(meetingId)
        )
      ).json()
    ).data.id

    await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )

    await sql(
      "UPDATE decisions SET status = 'ADOPTED', final_source = 'HISTORICAL_IMPORT' WHERE id = $1",
      [decId]
    )

    await b.archiveDecisionRoute(
      request(`${DECISIONS}/${decId}/archive`, {
        method: "POST",
        cookie: archivist,
      }),
      routeParams(decId)
    )

    const [docMinutes] = await sql<{ id: string }>(
      `INSERT INTO documents (id, reference, title, type, status, visibility)
       VALUES (gen_random_uuid(), 'DOC-PV-HIST-1', 'Procès-Verbal Historique Année 2025', 'MINUTES', 'APPROVED', 'COMMITTEE')
       RETURNING id`
    )
    await b.archiveDocumentRoute(
      request(`${DOCUMENTS}/${docMinutes.id}/archive`, {
        method: "POST",
        cookie: archivist,
      }),
      routeParams(docMinutes.id)
    )

    // Recherche insensible à la casse, accents et ponctuation
    const searchRes = await b.listArchivesRoute(
      request(
        `${ARCHIVES}?q=${encodeURIComponent("deliberation energie solaire")}`,
        {
          cookie: archivist,
        }
      )
    )
    assert.equal(searchRes.status, 200)
    const searchBody = await searchRes.json()
    assert.equal(searchBody.page.total, 1)
    assert.equal(searchBody.data[0].type, "DECISION")
    assert.equal(searchBody.data[0].id, decId)

    // Filtre type=MINUTES inclut les documents de catégorie DocumentType.MINUTES
    const minutesFilterRes = await b.listArchivesRoute(
      request(`${ARCHIVES}?type=MINUTES`, { cookie: archivist })
    )
    assert.equal(minutesFilterRes.status, 200)
    const minutesFilterBody = await minutesFilterRes.json()
    assert.ok(
      minutesFilterBody.data.some(
        (item: { type: string; id: string }) =>
          item.type === "DOCUMENT" && item.id === docMinutes.id
      )
    )
    const [privateDocument] = await sql<{ id: string }>(
      `INSERT INTO documents (id, reference, title, type, status, visibility)
       VALUES (gen_random_uuid(), 'DOC-PV-PRIVATE', 'Note de présidence confidentielle', 'REPORT', 'APPROVED', 'PRESIDENCY')
       RETURNING id`
    )
    assert.equal(
      (
        await b.archiveDocumentRoute(
          request(`${DOCUMENTS}/${privateDocument.id}/archive`, {
            method: "POST",
            cookie: archivist,
          }),
          routeParams(privateDocument.id)
        )
      ).status,
      200
    )
    const member = await signInAs("membre@comite.test")
    const privateSearch = await b.listArchivesRoute(
      request(`${ARCHIVES}?q=DOC-PV-PRIVATE`, { cookie: member })
    )
    assert.equal(privateSearch.status, 200)
    assert.equal((await privateSearch.json()).page.total, 0)
    const admin = await signInAs("admin@comite.test")
    const adminArchives = await b.listArchivesRoute(
      request(`${ARCHIVES}?meetingId=${meetingId}`, { cookie: admin })
    )
    assert.equal(adminArchives.status, 200)
    assert.ok(
      (await adminArchives.json()).data.some(
        ({ id }: { id: string }) => id === decId
      )
    )
  })
})
