import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

/**
 * Tests d'intégration et de règles métier du module meetings
 * (planification, mandats aux bornes, visibilité RBAC, convocations/renvoi/union,
 * annulation, démarrage, feuille de présence, clôture vs scrutins, concurrence).
 *
 * Exécuté sur une base PostgreSQL vierge et dédiée via tests/database/environment.ts.
 * Lancement : pnpm test:backend
 */

const ORIGIN = "http://localhost:3000"
const SIGN_IN = "/api/v1/auth/sign-in"
const MEETINGS = "/api/v1/meetings"

let run: TestRun
let b: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    signInModule,
    meetingsModule,
    meetingIdModule,
    participantsModule,
    attendanceModule,
    invitationsModule,
    remindersModule,
    cancelModule,
    startModule,
    closeModule,
    inboxModule,
    rateLimit,
    env,
    prismaModule,
  ] = await Promise.all([
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/meetings/route"),
    import("@/app/api/v1/meetings/[id]/route"),
    import("@/app/api/v1/meetings/[id]/participants/route"),
    import("@/app/api/v1/meetings/[id]/attendance/route"),
    import("@/app/api/v1/meetings/[id]/invitations/route"),
    import("@/app/api/v1/meetings/[id]/reminders/route"),
    import("@/app/api/v1/meetings/[id]/cancel/route"),
    import("@/app/api/v1/meetings/[id]/start/route"),
    import("@/app/api/v1/meetings/[id]/close/route"),
    import("@/app/api/v1/meetings/inbox/route"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@/lib/prisma"),
  ])

  return {
    signInRoute: signInModule.POST,
    listMeetingsRoute: meetingsModule.GET,
    createMeetingRoute: meetingsModule.POST,
    getMeetingRoute: meetingIdModule.GET,
    updateMeetingRoute: meetingIdModule.PATCH,
    replaceParticipantsRoute: participantsModule.PUT,
    updateAttendanceRoute: attendanceModule.PATCH,
    sendInvitationsRoute: invitationsModule.POST,
    sendReminderRoute: remindersModule.POST,
    cancelMeetingRoute: cancelModule.POST,
    startMeetingRoute: startModule.POST,
    closeMeetingRoute: closeModule.POST,
    listInboxRoute: inboxModule.GET,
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

describe("planification, validation et mandats aux bornes", () => {
  it("refuse les requêtes non authentifiées (401)", async () => {
    assert.equal((await b.listMeetingsRoute(request(MEETINGS))).status, 401)
    assert.equal(
      (
        await b.createMeetingRoute(
          request(
            MEETINGS,
            jsonReq("POST", {
              title: "Séance anonyme",
              meetingDate: "2026-09-15",
              startTime: "09:00",
              endTime: "11:00",
              location: "Salle A",
            })
          )
        )
      ).status,
      401
    )
  })

  it("réserve la création à SECRETARY (403 pour PRESIDENT, ADMIN, MEMBER, ARCHIVIST)", async () => {
    for (const email of [
      "president@comite.test",
      "admin@comite.test",
      "membre@comite.test",
      "archives@comite.test",
    ]) {
      const cookie = await signInAs(email)
      const res = await b.createMeetingRoute(
        request(MEETINGS, {
          ...jsonReq("POST", {
            title: "Réunion interdite",
            meetingDate: "2026-09-15",
            startTime: "09:00",
            endTime: "11:00",
            location: "Salle A",
          }),
          cookie,
        })
      )
      assert.equal(res.status, 403, `Attendu 403 pour ${email}`)
      assert.equal((await res.json()).error.code, "FORBIDDEN")
    }
  })

  it("valide les horaires (endTime <= startTime -> 400), doublons et champs inconnus", async () => {
    const secretary = await signInAs("secretaire@comite.test")

    // Heure de fin égale ou antérieure au début
    const badTimeRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Horaire invalide",
          meetingDate: "2026-09-15",
          startTime: "11:00",
          endTime: "11:00",
          location: "Salle A",
        }),
        cookie: secretary,
      })
    )
    assert.equal(badTimeRes.status, 400)
    assert.equal((await badTimeRes.json()).error.code, "VALIDATION_ERROR")

    // Doublons dans memberIds
    const [member] = await sql<{ id: string }>("SELECT id FROM members LIMIT 1")
    const dupMembersRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Doublon participant",
          meetingDate: "2026-09-15",
          startTime: "09:00",
          endTime: "10:30",
          location: "Salle A",
          memberIds: [member.id, member.id],
        }),
        cookie: secretary,
      })
    )
    assert.equal(dupMembersRes.status, 400)

    // Champ inconnu (status fourni par le client -> Zod strict)
    const unknownFieldRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Champ inconnu",
          meetingDate: "2026-09-15",
          startTime: "09:00",
          endTime: "10:30",
          location: "Salle A",
          status: "IN_PROGRESS",
        }),
        cookie: secretary,
      })
    )
    assert.equal(unknownFieldRes.status, 400)
  })

  it("vérifie les mandats aux bornes inclusives et revalide lors d'un changement de date (422 MANDATE_NOT_APPLICABLE)", async () => {
    const secretary = await signInAs("secretaire@comite.test")

    // Créer un siège et un membre avec un mandat borné exactement sur [2027-03-01, 2027-03-31]
    const [seat] = await sql<{ id: string }>(
      `INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Bornes Test') RETURNING id`
    )
    const [member] = await sql<{ id: string }>(
      `INSERT INTO members (id, full_name, email)
       VALUES (gen_random_uuid(), 'Membre Bornes', 'bornes.meeting@comite.test')
       RETURNING id`
    )
    const [mandate] = await sql<{ id: string }>(
      `INSERT INTO mandates (id, member_id, seat_id, function, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'MEMBER', 'TITULAR', '2027-03-01', '2027-03-31')
       RETURNING id`,
      [member.id, seat.id]
    )

    // 1. Le jour de fin exact (2027-03-31, borne inclusive) -> 201 + mandateId déterminé automatiquement
    const createRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance dernière borne",
          meetingDate: "2027-03-31",
          startTime: "09:30",
          endTime: "11:30",
          location: "Salle Conseil",
          description: "Ordre du jour préliminaire",
          memberIds: [member.id],
        }),
        cookie: secretary,
      })
    )
    assert.equal(createRes.status, 201)
    const created = (await createRes.json()).data
    assert.equal(created.status, "PLANNED")
    assert.equal(created.participants.length, 1)
    assert.equal(created.participants[0].memberId, member.id)
    assert.equal(created.participants[0].mandateId, mandate.id)

    // Vérifier l'événement d'audit MEETING_PLANNED
    const audits = await sql(
      "SELECT operation FROM audit_events WHERE entity_id = $1 AND operation = 'MEETING_PLANNED'",
      [created.id]
    )
    assert.equal(audits.length, 1)

    // 2. Déplacer la réunion au lendemain (2027-04-01) sans retirer ce membre -> 422 MANDATE_NOT_APPLICABLE
    const moveInvalidRes = await b.updateMeetingRoute(
      request(`${MEETINGS}/${created.id}`, {
        ...jsonReq("PATCH", { meetingDate: "2027-04-01" }),
        cookie: secretary,
      }),
      routeParams(created.id)
    )
    assert.equal(moveInvalidRes.status, 422)
    assert.equal(
      (await moveInvalidRes.json()).error.code,
      "MANDATE_NOT_APPLICABLE"
    )

    // 3. Modification conjointe de la date (2027-04-01) ET de la liste (retirer le membre expiré) -> 200
    const moveJointRes = await b.updateMeetingRoute(
      request(`${MEETINGS}/${created.id}`, {
        ...jsonReq("PATCH", { meetingDate: "2027-04-01", memberIds: [] }),
        cookie: secretary,
      }),
      routeParams(created.id)
    )
    assert.equal(moveJointRes.status, 200)
    const updated = (await moveJointRes.json()).data
    assert.equal(updated.meetingDate, "2027-04-01")
    assert.equal(updated.participants.length, 0)
  })
})

describe("périmètre de visibilité par rôle (liste, détail, membre, archiviste, admin)", () => {
  it("étend la lecture des réunions à ADMIN et préserve les périmètres MEMBER et ARCHIVIST", async () => {
    const secretary = await signInAs("secretaire@comite.test")

    // Récupérer le membre lié au compte membre@comite.test
    const [invitedAccount] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )
    assert.ok(invitedAccount?.member_id)

    // Créer un autre membre avec compte actif NON invité
    const [seat] = await sql<{ id: string }>(
      `INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Visibilité') RETURNING id`
    )
    const [outsiderMember] = await sql<{ id: string }>(
      `INSERT INTO members (id, full_name, email)
       VALUES (gen_random_uuid(), 'Membre Non Invité', 'outsider.member@comite.test')
       RETURNING id`
    )
    await sql(
      `INSERT INTO mandates (id, member_id, seat_id, function, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'MEMBER', 'TITULAR', '2026-01-01', '2028-12-31')`,
      [outsiderMember.id, seat.id]
    )
    const [adminAccount] = await sql<{ password_hash: string }>(
      "SELECT password_hash FROM accounts WHERE email = 'admin@comite.test'"
    )
    await sql(
      `INSERT INTO accounts (id, first_name, last_name, email, password_hash, role, is_active, member_id)
       VALUES (gen_random_uuid(), 'Outsider', 'Member', 'outsider.vis@comite.test', $1, 'MEMBER', true, $2)`,
      [adminAccount.password_hash, outsiderMember.id]
    )

    // Créer une réunion PLANNED où seul invitedAccount.member_id participe
    const createRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Réunion Confidentielle Visibilité",
          meetingDate: "2026-10-20",
          startTime: "14:00",
          endTime: "16:00",
          location: "Salle B",
          memberIds: [invitedAccount.member_id],
        }),
        cookie: secretary,
      })
    )
    assert.equal(createRes.status, 201)
    const meetingId = (await createRes.json()).data.id

    await sql(
      `INSERT INTO agenda_proposals (id, meeting_id, author_member_id, title, status)
       SELECT gen_random_uuid(), $1, member_id, 'Proposition du secrétaire', 'PROPOSED'
       FROM accounts WHERE email = 'secretaire@comite.test'`,
      [meetingId]
    )
    // 1. Membre invité -> voit la réunion en liste (200) et en détail (200)
    const invitedCookie = await signInAs("membre@comite.test")
    const invitedListRes = await b.listMeetingsRoute(
      request(`${MEETINGS}?q=Confidentielle`, { cookie: invitedCookie })
    )
    assert.equal(invitedListRes.status, 200)
    assert.equal((await invitedListRes.json()).page.total, 1)

    const invitedDetailRes = await b.getMeetingRoute(
      request(`${MEETINGS}/${meetingId}`, { cookie: invitedCookie }),
      routeParams(meetingId)
    )
    assert.equal(invitedDetailRes.status, 200)
    const invitedDetail = (await invitedDetailRes.json()).data
    assert.equal(invitedDetail.agenda[0].title, "Proposition du secrétaire")
    assert.notEqual(
      invitedDetail.agenda[0].authorMemberId,
      invitedAccount.member_id
    )

    // 2. Membre non invité -> absent de la liste (total 0) et 404 sur lien direct
    const outsiderCookie = await signInAs("outsider.vis@comite.test")
    const outsiderListRes = await b.listMeetingsRoute(
      request(`${MEETINGS}?q=Confidentielle`, { cookie: outsiderCookie })
    )
    assert.equal(outsiderListRes.status, 200)
    assert.equal((await outsiderListRes.json()).page.total, 0)

    const outsiderDetailRes = await b.getMeetingRoute(
      request(`${MEETINGS}/${meetingId}`, { cookie: outsiderCookie }),
      routeParams(meetingId)
    )
    assert.equal(outsiderDetailRes.status, 404)

    // 3. ADMIN sans membre lié : liste, détail et agenda accessibles.
    const adminCookie = await signInAs("admin@comite.test")
    const adminDetailRes = await b.getMeetingRoute(
      request(`${MEETINGS}/${meetingId}`, { cookie: adminCookie }),
      routeParams(meetingId)
    )
    assert.equal(adminDetailRes.status, 200)
    assert.equal(
      (await adminDetailRes.json()).data.agenda[0].status,
      "PROPOSED"
    )
    const adminList = await b.listMeetingsRoute(
      request(`${MEETINGS}?status=PLANNED&q=Confidentielle`, {
        cookie: adminCookie,
      })
    )
    assert.equal(adminList.status, 200)
    assert.equal((await adminList.json()).page.total, 1)
    assert.equal(
      (
        await b.updateMeetingRoute(
          request(`${MEETINGS}/${meetingId}`, {
            ...jsonReq("PATCH", { title: "Interdit" }),
            cookie: adminCookie,
          }),
          routeParams(meetingId)
        )
      ).status,
      403
    )

    // 4. ARCHIVIST -> ne voit pas la réunion tant qu'elle est PLANNED (404), mais la voit une fois CLOSED (200)
    const archivistCookie = await signInAs("archives@comite.test")
    assert.equal(
      (
        await b.getMeetingRoute(
          request(`${MEETINGS}/${meetingId}`, { cookie: archivistCookie }),
          routeParams(meetingId)
        )
      ).status,
      404
    )

    // Passer la réunion à CLOSED en base pour vérifier l'accès archiviste
    await sql(
      "UPDATE meetings SET status = 'CLOSED', closed_at = NOW() WHERE id = $1",
      [meetingId]
    )
    const archivistClosedRes = await b.getMeetingRoute(
      request(`${MEETINGS}/${meetingId}`, { cookie: archivistCookie }),
      routeParams(meetingId)
    )
    assert.equal(archivistClosedRes.status, 200)
    assert.deepEqual((await archivistClosedRes.json()).data.agenda, [])
  })
})

describe("rappel manuel de réunion", () => {
  it("notifie le participant actif sans convocation et refuse un membre ou une réunion annulée", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const member = await signInAs("membre@comite.test")
    const [account] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'membre@comite.test'"
    )
    const created = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance avec rappel manuel",
          meetingDate: "2026-11-12",
          startTime: "10:00",
          endTime: "12:00",
          location: "Salle R",
          memberIds: [account.member_id],
        }),
        cookie: secretary,
      })
    )
    assert.equal(created.status, 201)
    const { id } = (await created.json()).data
    const send = (cookie: string) =>
      b.sendReminderRoute(
        request(`${MEETINGS}/${id}/reminders`, { method: "POST", cookie }),
        routeParams(id)
      )

    assert.equal((await send(member)).status, 403)
    const sent = await send(secretary)
    assert.equal(sent.status, 200)
    assert.equal((await sent.json()).data.invitationsSentAt, null)

    const cancelled = await b.cancelMeetingRoute(
      request(`${MEETINGS}/${id}/cancel`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(id)
    )
    assert.equal(cancelled.status, 200)
    assert.equal((await send(secretary)).status, 409)

    const notices = await sql<{ recipient_account_id: string; kind: string }>(
      "SELECT recipient_account_id, kind FROM notifications WHERE target_id = $1",
      [id]
    )
    assert.deepEqual(notices, [
      { recipient_account_id: account.id, kind: "rappel-reunion" },
    ])
    assert.equal(
      (
        await sql(
          "SELECT id FROM audit_events WHERE entity_id = $1 AND operation = 'MEETING_REMINDER_SENT'",
          [id]
        )
      ).length,
      1
    )
  })
})

describe("convocations, modifications après envoi et annulation", () => {
  it("refuse la convocation sans destinataire actif (409), gère le renvoi, l'union des destinataires et l'annulation", async () => {
    const secretary = await signInAs("secretaire@comite.test")

    // Créer un membre SANS compte utilisateur actif
    const [seat] = await sql<{ id: string }>(
      `INSERT INTO seats (id, label) VALUES (gen_random_uuid(), 'Siège Convoc Test') RETURNING id`
    )
    const [noAccountMember] = await sql<{ id: string }>(
      `INSERT INTO members (id, full_name, email)
       VALUES (gen_random_uuid(), 'Membre Sans Compte', 'sanscompte@comite.test')
       RETURNING id`
    )
    await sql(
      `INSERT INTO mandates (id, member_id, seat_id, function, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'MEMBER', 'TITULAR', '2026-01-01', '2028-12-31')`,
      [noAccountMember.id, seat.id]
    )

    // Réunion 1 : participant sans compte actif -> convocation refusée (409 NO_ACTIVE_INVITEES)
    const createRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance Convocations",
          meetingDate: "2026-11-10",
          startTime: "10:00",
          endTime: "12:00",
          location: "Salle C",
          memberIds: [noAccountMember.id],
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await createRes.json()).data.id

    const emptyInviteRes = await b.sendInvitationsRoute(
      request(`${MEETINGS}/${meetingId}/invitations`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(emptyInviteRes.status, 409)
    assert.equal((await emptyInviteRes.json()).error.code, "NO_ACTIVE_INVITEES")

    // Ajouter deux membres ayant des comptes actifs (membre@comite.test et president@comite.test)
    const [accMember] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'membre@comite.test'"
    )
    const [accPresident] = await sql<{ id: string; member_id: string }>(
      "SELECT id, member_id FROM accounts WHERE email = 'president@comite.test'"
    )

    const putPartRes = await b.replaceParticipantsRoute(
      request(`${MEETINGS}/${meetingId}/participants`, {
        ...jsonReq("PUT", { memberIds: [accMember.member_id] }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(putPartRes.status, 200)

    // 1er envoi de convocation -> 200 + invitationsSentAt renseigné + 1 notification CONVOCATION
    const invite1Res = await b.sendInvitationsRoute(
      request(`${MEETINGS}/${meetingId}/invitations`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(invite1Res.status, 200)
    const firstSentAt = (await invite1Res.json()).data.invitationsSentAt
    assert.ok(firstSentAt)

    // Renvoi volontaire -> 200 + nouvelle notification
    const invite2Res = await b.sendInvitationsRoute(
      request(`${MEETINGS}/${meetingId}/invitations`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(invite2Res.status, 200)
    const convocations = await sql(
      "SELECT id FROM notifications WHERE target_id = $1 AND kind = 'convocation'",
      [meetingId]
    )
    assert.equal(convocations.length, 2)

    // Modification significative après convocation : remplacement de accMember par accPresident
    // -> doit notifier l'UNION des anciens et nouveaux participants actifs (accMember + accPresident)
    const patchAfterInviteRes = await b.updateMeetingRoute(
      request(`${MEETINGS}/${meetingId}`, {
        ...jsonReq("PATCH", {
          location: "Amphithéâtre",
          memberIds: [accPresident.member_id],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(patchAfterInviteRes.status, 200)

    const modNotifs = await sql<{ recipient_account_id: string }>(
      "SELECT recipient_account_id FROM notifications WHERE target_id = $1 AND kind = 'reunion-modifiee'",
      [meetingId]
    )
    const modRecipients = new Set(modNotifs.map((n) => n.recipient_account_id))
    assert.equal(modRecipients.size, 2)
    assert.ok(modRecipients.has(accMember.id))
    assert.ok(modRecipients.has(accPresident.id))

    // Simuler que accMember a supprimé/archivé ses notifications de sa boîte
    await sql(
      "UPDATE notifications SET deleted_at = NOW() WHERE target_id = $1 AND recipient_account_id = $2",
      [meetingId, accMember.id]
    )

    // Seul accMember a été convoqué. Un avis de modification n'est pas une convocation.
    const cancelRes = await b.cancelMeetingRoute(
      request(`${MEETINGS}/${meetingId}/cancel`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(cancelRes.status, 200)
    assert.equal((await cancelRes.json()).data.status, "CANCELLED")

    const cancelNotifs = await sql<{
      id: string
      recipient_account_id: string
    }>(
      "SELECT id, recipient_account_id FROM notifications WHERE target_id = $1 AND kind = 'reunion-annulee'",
      [meetingId]
    )
    assert.deepEqual(
      cancelNotifs.map((item) => item.recipient_account_id),
      [accMember.id]
    )

    const recipientCookie = await signInAs("membre@comite.test")
    const inbox = await b.listInboxRoute(
      request(`${MEETINGS}/inbox`, { cookie: recipientCookie })
    )
    assert.equal(inbox.status, 200)
    const notices = (await inbox.json()).data
    const cancellation = notices.find(
      (item: { id: string }) => item.id === cancelNotifs[0].id
    )
    assert.equal(cancellation?.targetId, null)
    assert.equal(cancellation.title, "Notification interne")
    const secretaryInbox = await b.listInboxRoute(
      request(`${MEETINGS}/inbox`, { cookie: secretary })
    )
    assert.ok(
      !(await secretaryInbox.json()).data.some(
        (item: { id: string }) => item.id === cancelNotifs[0].id
      )
    )
    assert.equal(
      (await b.listInboxRoute(request(`${MEETINGS}/inbox`))).status,
      401
    )
    assert.equal(
      (
        await sql(
          "SELECT id FROM audit_events WHERE entity_id = $1 AND operation = 'MEETING_CANCELLED'",
          [meetingId]
        )
      ).length,
      1
    )

    // Une réunion annulée ne peut plus être modifiée (409 MEETING_STATE_CONFLICT)
    const patchCancelledRes = await b.updateMeetingRoute(
      request(`${MEETINGS}/${meetingId}`, {
        ...jsonReq("PATCH", { title: "Tentative post-annulation" }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(patchCancelledRes.status, 409)
    assert.equal(
      (await patchCancelledRes.json()).error.code,
      "MEETING_STATE_CONFLICT"
    )
  })

  it("annule une réunion jamais convoquée sans créer de notification", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const createRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance sans convocation",
          meetingDate: "2026-11-25",
          startTime: "09:00",
          endTime: "10:00",
          location: "Salle D",
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await createRes.json()).data.id

    const cancelRes = await b.cancelMeetingRoute(
      request(`${MEETINGS}/${meetingId}/cancel`, {
        method: "POST",
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(cancelRes.status, 200)
    assert.equal((await cancelRes.json()).data.status, "CANCELLED")

    const notifs = await sql(
      "SELECT id FROM notifications WHERE target_id = $1",
      [meetingId]
    )
    assert.equal(notifs.length, 0)
  })
})

describe("déroulement de séance (démarrage, présences, scrutins ouverts, clôture)", () => {
  it("vérifie les prérequis de démarrage, la gestion des présences et le blocage de clôture avec scrutin ouvert", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accMember] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    // 1. Créer une réunion sans participant -> démarrage refusé (409 MEETING_START_REQUIREMENTS)
    const createRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance Plénière",
          meetingDate: "2026-12-05",
          startTime: "09:00",
          endTime: "12:00",
          location: "Grande Salle",
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await createRes.json()).data.id

    const startNoPartRes = await b.startMeetingRoute(
      request(`${MEETINGS}/${meetingId}/start`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(startNoPartRes.status, 409)
    assert.equal(
      (await startNoPartRes.json()).error.code,
      "MEETING_START_REQUIREMENTS"
    )

    // 2. Ajouter un participant, mais aucun point d'agenda APPROVED -> démarrage refusé (409)
    const putPartRes = await b.replaceParticipantsRoute(
      request(`${MEETINGS}/${meetingId}/participants`, {
        ...jsonReq("PUT", { memberIds: [accMember.member_id] }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    const participantId = (await putPartRes.json()).data.participants[0].id

    const startNoAgendaRes = await b.startMeetingRoute(
      request(`${MEETINGS}/${meetingId}/start`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(startNoAgendaRes.status, 409)
    assert.equal(
      (await startNoAgendaRes.json()).error.code,
      "MEETING_START_REQUIREMENTS"
    )

    // Renseigner les présences avant démarrage -> refusé (409 MEETING_STATE_CONFLICT)
    const attBeforeStartRes = await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId, attendance: true }],
        }),
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(attBeforeStartRes.status, 409)

    // 3. Ajouter un point d'agenda APPROVED et démarrer par PRESIDENT -> 200 IN_PROGRESS
    const [agendaItem] = await sql<{ id: string }>(
      `INSERT INTO agenda_proposals (id, meeting_id, author_member_id, title, description, status, sort_order)
       VALUES (gen_random_uuid(), $1, $2, 'Point 1 approuvé', 'Validation budget', 'APPROVED', 1)
       RETURNING id`,
      [meetingId, accMember.member_id]
    )

    const startOkRes = await b.startMeetingRoute(
      request(`${MEETINGS}/${meetingId}/start`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(startOkRes.status, 200)
    const started = (await startOkRes.json()).data
    assert.equal(started.status, "IN_PROGRESS")
    assert.ok(started.startedAt)

    // Une fois IN_PROGRESS, planification et participants sont figés (409)
    assert.equal(
      (
        await b.updateMeetingRoute(
          request(`${MEETINGS}/${meetingId}`, {
            ...jsonReq("PATCH", { location: "Autre salle" }),
            cookie: secretary,
          }),
          routeParams(meetingId)
        )
      ).status,
      409
    )

    // 4. Renseigner la présence (présent = true, puis null) par PRESIDENT et SECRETARY
    const attPresentRes = await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId, attendance: true }],
        }),
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(attPresentRes.status, 200)
    const attData = (await attPresentRes.json()).data.participants[0]
    assert.equal(attData.attendance, true)
    assert.ok(attData.attendanceRecordedAt)

    // Refuser un participantId d'une autre réunion (400)
    const [otherParticipant] = await sql<{ id: string }>(
      "SELECT id FROM meeting_participants WHERE meeting_id <> $1 LIMIT 1",
      [meetingId]
    )
    if (otherParticipant) {
      const wrongMeetingAttRes = await b.updateAttendanceRoute(
        request(`${MEETINGS}/${meetingId}/attendance`, {
          ...jsonReq("PATCH", {
            entries: [
              { participantId: otherParticipant.id, attendance: false },
            ],
          }),
          cookie: secretary,
        }),
        routeParams(meetingId)
      )
      assert.equal(wrongMeetingAttRes.status, 400)
    }

    // 5. Créer une décision et un scrutin OPEN lié -> clôture refusée (409 MEETING_OPEN_BALLOT)
    const [decision] = await sql<{ id: string }>(
      `INSERT INTO decisions (id, meeting_id, agenda_proposal_id, reference, title, decision_date, status)
       VALUES (gen_random_uuid(), $1, $2, 'DEC-TEST-OPEN-01', 'Décision test', '2026-12-05', 'PENDING')
       RETURNING id`,
      [meetingId, agendaItem.id]
    )
    const [ballot] = await sql<{ id: string }>(
      `INSERT INTO ballots (id, decision_id, meeting_id, state)
       VALUES (gen_random_uuid(), $1, $2, 'OPEN')
       RETURNING id`,
      [decision.id, meetingId]
    )

    const closeOpenBallotRes = await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(closeOpenBallotRes.status, 409)
    assert.equal(
      (await closeOpenBallotRes.json()).error.code,
      "MEETING_OPEN_BALLOT"
    )

    await sql(
      `INSERT INTO ballot_votes (id, ballot_id, meeting_id, participation_id, mandate_id, seat_id, choice, voted_at)
       SELECT gen_random_uuid(), $1, p.meeting_id, p.id, p.mandate_id, m.seat_id, 'FOR', NOW()
       FROM meeting_participants p JOIN mandates m ON m.id = p.mandate_id
       WHERE p.id = $2`,
      [ballot.id, participantId]
    )
    assert.equal(
      (
        await sql("SELECT id FROM ballot_votes WHERE ballot_id = $1", [
          ballot.id,
        ])
      ).length,
      1
    )
    const absent = await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId, attendance: false }],
        }),
        cookie: secretary,
      }),
      routeParams(meetingId)
    )
    assert.equal(absent.status, 200)
    assert.equal(
      (await absent.json()).data.participants[0].representsSeat,
      false
    )
    assert.equal(
      (
        await sql("SELECT id FROM ballot_votes WHERE ballot_id = $1", [
          ballot.id,
        ])
      ).length,
      0
    )

    // 6. Clôturer le scrutin (1. résultat tant que OPEN, 2. passage à CLOSED dans la même transaction) puis clôturer la séance -> 200 CLOSED
    await withConnection(run, async (db) => {
      await db.query("BEGIN")
      try {
        await db.query(
          `INSERT INTO ballot_results (
             id, ballot_id, captured_at, quorum_percent, majority_percent, rule_version,
             active_seat_count, represented_seat_count, quorum_min_seats, participation_percent,
             for_count, against_count, abstain_count, votes_cast, uncast_count, expressed_count,
             snapshot_version, quorum_reached, outcome, representation_snapshot, presence_snapshot
           ) VALUES (
             gen_random_uuid(), $1, NOW(), 60.00, 50.00, 'v1',
             1, 1, 1, 100,
             1, 0, 0, 1, 0, 1,
             1, true, 'ADOPTED', '[]'::jsonb, '[]'::jsonb
           )`,
          [ballot.id]
        )
        await db.query(
          "UPDATE ballots SET state = 'CLOSED', closed_at = NOW() WHERE id = $1",
          [ballot.id]
        )
        await db.query("COMMIT")
      } catch (err) {
        await db.query("ROLLBACK")
        throw err
      }
    })

    const closeOkRes = await b.closeMeetingRoute(
      request(`${MEETINGS}/${meetingId}/close`, {
        method: "POST",
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(closeOkRes.status, 200)
    const closed = (await closeOkRes.json()).data
    assert.equal(closed.status, "CLOSED")
    assert.ok(closed.closedAt)

    // Les présences sont figées après clôture (409)
    const attAfterCloseRes = await b.updateAttendanceRoute(
      request(`${MEETINGS}/${meetingId}/attendance`, {
        ...jsonReq("PATCH", {
          entries: [{ participantId, attendance: false }],
        }),
        cookie: president,
      }),
      routeParams(meetingId)
    )
    assert.equal(attAfterCloseRes.status, 409)
  })
})

describe("concurrence transactionnelle", () => {
  it("sérialise un démarrage simultané contre une modification ou annulation et préserve un état final cohérent", async () => {
    const secretary = await signInAs("secretaire@comite.test")
    const president = await signInAs("president@comite.test")

    const [accMember] = await sql<{ member_id: string }>(
      "SELECT member_id FROM accounts WHERE email = 'membre@comite.test'"
    )

    const createRes = await b.createMeetingRoute(
      request(MEETINGS, {
        ...jsonReq("POST", {
          title: "Séance Concurrence",
          meetingDate: "2026-12-18",
          startTime: "10:00",
          endTime: "11:30",
          location: "Salle E",
          memberIds: [accMember.member_id],
        }),
        cookie: secretary,
      })
    )
    const meetingId = (await createRes.json()).data.id

    await sql(
      `INSERT INTO agenda_proposals (id, meeting_id, author_member_id, title, description, status, sort_order)
       VALUES (gen_random_uuid(), $1, $2, 'Point Concurrence', 'Test', 'APPROVED', 1)`,
      [meetingId, accMember.member_id]
    )

    // Exécuter simultanément : démarrage (PRESIDENT) vs annulation (SECRETARY) vs modification (SECRETARY)
    const [startRes, cancelRes, patchRes] = await Promise.all([
      b.startMeetingRoute(
        request(`${MEETINGS}/${meetingId}/start`, {
          method: "POST",
          cookie: president,
        }),
        routeParams(meetingId)
      ),
      b.cancelMeetingRoute(
        request(`${MEETINGS}/${meetingId}/cancel`, {
          method: "POST",
          cookie: secretary,
        }),
        routeParams(meetingId)
      ),
      b.updateMeetingRoute(
        request(`${MEETINGS}/${meetingId}`, {
          ...jsonReq("PATCH", { location: "Salle Modifiée Concurrence" }),
          cookie: secretary,
        }),
        routeParams(meetingId)
      ),
    ])

    const statuses = [startRes.status, cancelRes.status, patchRes.status]
    // Exactement un vainqueur pour le changement d'état (200), les opérations incompatibles renvoient 409
    assert.ok(
      statuses.includes(200),
      `Au moins une opération doit réussir : ${statuses}`
    )
    assert.ok(
      statuses.includes(409),
      `Les opérations concurrentes en conflit doivent être rejetées (409) : ${statuses}`
    )

    // Vérifier la cohérence finale en base
    const [finalRow] = await sql<{
      status: string
      started_at: Date | null
      location: string
    }>("SELECT status, started_at, location FROM meetings WHERE id = $1", [
      meetingId,
    ])

    if (finalRow.status === "IN_PROGRESS") {
      assert.ok(finalRow.started_at !== null)
      assert.equal(cancelRes.status, 409)
    } else if (finalRow.status === "CANCELLED") {
      assert.equal(finalRow.started_at, null)
      assert.equal(startRes.status, 409)
    } else {
      assert.fail(`État final inattendu : ${finalRow.status}`)
    }
  })
})
