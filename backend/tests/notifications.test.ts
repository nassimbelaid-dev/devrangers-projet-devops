import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, it } from "node:test"
import { setTimeout } from "node:timers/promises"

import type {
  NotificationDetailDto,
  NotificationDto,
  NotificationSummaryDto,
} from "../modules/notifications/notifications.dto"
import type { NotificationEmission } from "../modules/notifications/notifications.emission"

import { provision, runPnpm } from "../../tests/database/environment"

const origin = "http://localhost:3000"
const root = "/api/v1/notifications"
const users = [
  "membre",
  "yanis",
  "admin",
  "president",
  "secretaire",
  "archives",
] as const
type User = (typeof users)[number]
const identities = new Map<
  User,
  { id: string; memberId: string | null; cookie: string }
>()
let app: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    list,
    item,
    summary,
    bulk,
    auth,
    db,
    transaction,
    emission,
    reminders,
    maintenance,
    invitations,
    cancellation,
    meetingInbox,
  ] = await Promise.all([
    import("@/app/api/v1/notifications/route"),
    import("@/app/api/v1/notifications/[id]/route"),
    import("@/app/api/v1/notifications/summary/route"),
    import("@/app/api/v1/notifications/mark-all-read/route"),
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/lib/prisma"),
    import("../db/transaction"),
    import("../modules/notifications/notifications.emission"),
    import("../modules/notifications/notifications.reminders"),
    import("../jobs/maintenance"),
    import("@/app/api/v1/meetings/[id]/invitations/route"),
    import("@/app/api/v1/meetings/[id]/cancel/route"),
    import("@/app/api/v1/meetings/inbox/route"),
  ])
  return {
    list: list.GET,
    item,
    summary: summary.GET,
    bulk: bulk.POST,
    signIn: auth.POST,
    db: db.prisma,
    transaction: transaction.runInCommitteeTransaction,
    ...emission,
    ...reminders,
    ...maintenance,
    invite: invitations.POST,
    cancel: cancellation.POST,
    meetingInbox: meetingInbox.GET,
  }
}

function request(
  path: string,
  method = "GET",
  user?: User,
  body?: unknown,
  requestOrigin = origin
) {
  const headers = new Headers({ origin: requestOrigin })
  if (user) headers.set("cookie", identities.get(user)!.cookie)
  if (body !== undefined) headers.set("content-type", "application/json")
  return new Request(origin + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

function context(id: string) {
  return { params: Promise.resolve({ id }) }
}

function detail(user: User, id: string) {
  return app.item.GET(request(`${root}/${id}`, "GET", user), context(id))
}

function patch(user: User, id: string, body: unknown, requestOrigin = origin) {
  return app.item.PATCH(
    request(`${root}/${id}`, "PATCH", user, body, requestOrigin),
    context(id)
  )
}

function withdraw(user: User, id: string) {
  return app.item.DELETE(request(`${root}/${id}`, "DELETE", user), context(id))
}

async function json<T>(response: Response) {
  assert.equal(response.status, 200, await response.clone().text())
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  return response.json() as Promise<{ data: T }>
}

async function summary(user: User = "membre") {
  return (
    await json<NotificationSummaryDto>(
      await app.summary(request(`${root}/summary`, "GET", user))
    )
  ).data
}

function account(user: User) {
  return identities.get(user)!.id
}

function member(user: User) {
  const id = identities.get(user)?.memberId
  assert.ok(id, user)
  return id
}

function notice(
  user: User,
  overrides: Partial<NotificationEmission> = {}
): NotificationEmission {
  return {
    recipientAccountId: account(user),
    kind: "RAPPEL_ACTION",
    category: "ACTIONS",
    title: "Titre personnel",
    preview: "Aperçu personnel",
    detail: "Détail personnel",
    context: "Contexte personnel",
    dedupeKey: randomUUID(),
    ...overrides,
  }
}

function date(day: string) {
  return new Date(`${day}T00:00:00Z`)
}

async function meeting(day = "2036-06-10", time = "12:00:00") {
  return app.db.meeting.create({
    data: {
      title: "Réunion de vérification",
      location: "Salle de vérification",
      meetingDate: date(day),
      startTime: new Date(`1970-01-01T${time}Z`),
      endTime: new Date("1970-01-01T23:59:00Z"),
    },
  })
}

async function addParticipant(meetingId: string, user: User) {
  const memberId = member(user)
  const mandate = await app.db.mandate.findFirstOrThrow({ where: { memberId } })
  return app.db.meetingParticipant.create({
    data: { meetingId, memberId, mandateId: mandate.id },
  })
}

async function action(
  assignee: User,
  due: string,
  status: "TODO" | "DONE" = "TODO"
) {
  const { _max } = await app.db.committeeAction.aggregate({
    where: { status },
    _max: { sortOrder: true },
  })
  return app.db.committeeAction.create({
    data: {
      title: "Action de vérification",
      assigneeMemberId: member(assignee),
      dueDate: date(due),
      status,
      sortOrder: (_max.sortOrder ?? -1) + 1,
    },
  })
}

before(async () => {
  const run = await provision()
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed")
  process.env.DATABASE_URL = run.url.href
  process.env.APP_ORIGIN = origin
  process.env.TRUST_PROXY = "false"
  app = await loadBackend()
  for (const user of users) {
    const email = `${user}@comite.test`
    const response = await app.signIn(
      request("/api/v1/auth/sign-in", "POST", undefined, {
        email,
        password: run.password,
      })
    )
    assert.equal(response.status, 200, user)
    const account = await app.db.account.findUniqueOrThrow({
      where: { email },
      select: { id: true, memberId: true },
    })
    identities.set(user, {
      ...account,
      cookie: response.headers.getSetCookie()[0].split(";")[0],
    })
  }
})

after(async () => {
  await app?.db.$disconnect()
})

it("protège les six routes, valide les entrées et isole les cinq rôles", async () => {
  const { id } = await app.db.notification.create({ data: notice("membre") })
  const path = `${root}/${id}`
  const bulk = `${root}/mark-all-read`
  for (const response of await Promise.all([
    app.list(request(root)),
    app.summary(request(`${root}/summary`)),
    app.item.GET(request(path), context(id)),
    app.item.PATCH(
      request(path, "PATCH", undefined, { read: true }),
      context(id)
    ),
    app.item.DELETE(request(path, "DELETE"), context(id)),
    app.bulk(request(bulk, "POST")),
  ])) {
    assert.equal(response.status, 401)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
  }
  for (const user of users.filter((user) => user !== "membre")) {
    assert.equal((await detail(user, id)).status, 404)
    const { data } = await json<NotificationDto[]>(
      await app.list(request(root, "GET", user))
    )
    assert.ok(data.every((item) => item.id !== id))
  }
  assert.equal((await patch("admin", id, { read: true })).status, 404)
  assert.equal((await withdraw("admin", id)).status, 404)
  assert.equal(
    (await patch("membre", id, { read: true }, "https://example.test")).status,
    403
  )
  assert.equal(
    (
      await app.bulk(
        request(bulk, "POST", "membre", undefined, "https://example.test")
      )
    ).status,
    403
  )
  assert.equal(
    (
      await app.item.DELETE(
        request(path, "DELETE", "membre", undefined, "https://example.test"),
        context(id)
      )
    ).status,
    403
  )
  for (const query of [
    "?read=1",
    "?view=deleted",
    "?page=0",
    "?pageSize=101",
    "?page=1&page=2",
    "?recipientAccountId=other",
    "?category=unknown",
  ]) {
    assert.equal(
      (await app.list(request(root + query, "GET", "membre"))).status,
      400,
      query
    )
  }
  for (const body of [
    {},
    { read: "true" },
    { archived: true, deletedAt: "now" },
  ]) {
    assert.equal((await patch("membre", id, body)).status, 400)
  }
  assert.equal((await detail("membre", "invalid-uuid")).status, 400)
  assert.equal(
    (await app.bulk(request(bulk, "POST", "membre", {}))).status,
    400
  )
  assert.equal(
    (await app.item.DELETE(request(path, "DELETE", "membre", {}), context(id)))
      .status,
    400
  )
  const owner = account("membre")
  await app.db.account.update({
    where: { id: owner },
    data: { isActive: false },
  })
  try {
    assert.equal((await app.list(request(root, "GET", "membre"))).status, 401)
  } finally {
    await app.db.account.update({
      where: { id: owner },
      data: { isActive: true },
    })
  }
})

it("filtre, pagine et trie les avis à date égale, avec un compteur indépendant", async () => {
  const baseline = await summary()
  const rows = await app.db.notification.createManyAndReturn({
    data: Array.from({ length: 28 }, () =>
      notice("membre", { createdAt: date("2090-01-01") })
    ),
  })
  const ids = rows
    .map(({ id }) => id)
    .sort()
    .reverse()
  const response = await app.list(
    request(`${root}?category=ACTIONS&view=inbox&read=false`, "GET", "membre")
  )
  assert.equal(response.status, 200)
  const { data, page } = await response.json()
  assert.deepEqual(
    data.map(({ id }: NotificationDto) => id),
    ids.slice(0, 25)
  )
  assert.equal(page.number, 1)
  assert.equal(page.size, 25)
  assert.ok(page.total >= 28)
  const pageTwo = await json<NotificationDto[]>(
    await app.list(request(`${root}?page=2&pageSize=25`, "GET", "membre"))
  )
  assert.deepEqual(
    pageTwo.data.slice(0, 3).map(({ id }) => id),
    ids.slice(25)
  )
  const after = await summary()
  assert.equal(after.unreadCount, baseline.unreadCount + 28)
  assert.deepEqual(
    after.recent.map(({ id }) => id),
    ids.slice(0, 5)
  )
})

it("conserve les dates des transitions répétées et traite le retrait comme terminal", async () => {
  const { id } = await app.db.notification.create({ data: notice("membre") })
  const initial = (
    await json<NotificationDetailDto>(await detail("membre", id))
  ).data
  assert.equal(initial.readAt, null)
  assert.equal(initial.detail, "Détail personnel")
  assert.equal("dedupeKey" in initial, false)
  const start = await summary()
  const archived = (
    await json<NotificationDetailDto>(
      await patch("membre", id, { read: true, archived: true })
    )
  ).data
  assert.ok(archived.readAt && archived.archivedAt)
  const repeated = (
    await json<NotificationDetailDto>(
      await patch("membre", id, { read: true, archived: true })
    )
  ).data
  assert.deepEqual(repeated, archived)
  assert.equal((await summary()).unreadCount, start.unreadCount - 1)
  const archives = await json<NotificationDto[]>(
    await app.list(request(`${root}?view=archived&read=true`, "GET", "membre"))
  )
  assert.ok(archives.data.some((row) => row.id === id))
  const restored = (
    await json<NotificationDetailDto>(
      await patch("membre", id, { read: false, archived: false })
    )
  ).data
  assert.equal(restored.archivedAt, null)
  assert.equal(restored.readAt, null)
  assert.equal((await summary()).unreadCount, start.unreadCount)
  const response = await withdraw("membre", id)
  assert.equal(response.status, 204)
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  assert.equal(await response.text(), "")
  assert.equal((await detail("membre", id)).status, 404)
  assert.equal((await patch("membre", id, { archived: false })).status, 404)
  assert.equal((await withdraw("membre", id)).status, 404)
  assert.equal((await summary()).unreadCount, start.unreadCount - 1)
  assert.ok(
    (await app.db.notification.findUniqueOrThrow({ where: { id } })).deletedAt
  )
})

it("marque uniquement la boîte courante et préserve les lectures existantes", async () => {
  const archivedAt = date("2025-01-01")
  const readAt = date("2025-01-02")
  const rows = []
  rows.push(
    await app.db.notification.create({
      data: { ...notice("membre"), archivedAt },
    })
  )
  rows.push(
    await app.db.notification.create({ data: { ...notice("membre"), readAt } })
  )
  rows.push(await app.db.notification.create({ data: notice("yanis") }))
  const [archived, read, other] = rows
  const bulkPath = `${root}/mark-all-read`
  const result = (
    await json<NotificationSummaryDto>(
      await app.bulk(request(bulkPath, "POST", "membre"))
    )
  ).data
  assert.equal(result.unreadCount, 0)
  assert.deepEqual(
    (
      await json<NotificationSummaryDto>(
        await app.bulk(request(bulkPath, "POST", "membre"))
      )
    ).data,
    result
  )
  assert.deepEqual(await summary(), result)
  for (const row of [archived, read, other]) {
    assert.deepEqual(
      (await app.db.notification.findUniqueOrThrow({ where: { id: row.id } }))
        .readAt,
      row.readAt
    )
  }
})

it("masque les textes et traductions lorsqu'une action est réattribuée", async () => {
  const task = await action("membre", "2036-06-09")
  const { id } = await app.db.notification.create({
    data: notice("membre", {
      targetType: "ACTION",
      targetId: task.id,
      senderName: "Émetteur privé",
      titleKey: "secret.title",
      messageKey: "secret.message",
      templateValues: { secret: "Confidentiel" },
      createdAt: date("2091-01-01"),
    }),
  })
  const allowed = (
    await json<NotificationDetailDto>(await detail("membre", id))
  ).data
  assert.deepEqual(allowed.target, { type: "ACTION", id: task.id })
  assert.deepEqual(allowed.templateValues, { secret: "Confidentiel" })
  await app.db.committeeAction.update({
    where: { id: task.id },
    data: { assigneeMemberId: member("yanis") },
  })
  const masked = (await json<NotificationDetailDto>(await detail("membre", id)))
    .data
  for (const key of [
    "target",
    "senderName",
    "titleKey",
    "messageKey",
    "templateValues",
  ] as const)
    assert.equal(masked[key], null)
  for (const key of ["title", "preview", "detail", "context"] as const)
    assert.notEqual(masked[key], allowed[key])
  const [{ data: listed }, summarized] = await Promise.all([
    app.list(request(root, "GET", "membre")).then(json<NotificationDto[]>),
    summary(),
  ])
  for (const item of [listed[0], summarized.recent[0]]) {
    assert.equal(item.id, id)
    assert.equal(item.target, null)
    assert.equal(item.title, masked.title)
    assert.equal(item.templateValues, null)
  }
})

it("masque aussi une réunion inaccessible dans l’ancienne boîte Réunions", async () => {
  const session = await meeting()
  const { id } = await app.db.notification.create({
    data: notice("membre", {
      kind: "REUNION_MODIFIEE",
      category: "MEETINGS",
      targetType: "MEETING",
      targetId: session.id,
    }),
  })
  const path = "/api/v1/meetings/inbox"
  const { data } = await json<
    { id: string; title: string; detail: string; targetId: string | null }[]
  >(await app.meetingInbox(request(path, "GET", "membre")))
  const item = data.find((entry) => entry.id === id)
  assert.equal(item?.targetId, null)
  assert.equal(item.title, "Notification interne")
  assert.equal(
    item.detail,
    "La cible de cette notification n’est plus accessible."
  )
  assert.equal((await withdraw("membre", id)).status, 204)
})

it("filtre les comptes inactifs, valide les cibles et déduplique après retrait", async () => {
  const session = await meeting()
  const item = notice("membre", { targetType: "MEETING", targetId: session.id })
  const inactive = await app.db.account.create({
    data: {
      firstName: "Compte",
      lastName: "Inactif",
      email: `${randomUUID()}@comite.test`,
      passwordHash: "test",
      role: "ADMIN",
      isActive: false,
    },
  })
  const payload = [item, item, { ...item, recipientAccountId: inactive.id }]
  assert.equal(await app.transaction((tx) => app.emit(tx, payload)), 1)
  assert.equal(await app.transaction((tx) => app.emit(tx, payload)), 0)
  const initial = await app.db.notification.findFirstOrThrow({
    where: { dedupeKey: item.dedupeKey },
  })
  assert.equal(initial.recipientAccountId, account("membre"))
  assert.equal((await withdraw("membre", initial.id)).status, 204)
  assert.equal(await app.transaction((tx) => app.emit(tx, payload)), 0)
  assert.equal(
    await app.db.notification.count({ where: { dedupeKey: item.dedupeKey } }),
    1
  )
  assert.equal((await detail("membre", initial.id)).status, 404)

  for (const invalid of [
    { ...item, targetType: null },
    { ...item, targetId: randomUUID() },
    { ...item, targetId: "invalide" },
    { ...item, targetType: "DECISION" as const },
  ]) {
    await assert.rejects(app.transaction((tx) => app.emit(tx, [invalid])))
  }
  const rolledBack = { ...item, dedupeKey: randomUUID() }
  await assert.rejects(
    app.transaction(async (tx) => {
      await tx.meeting.update({
        where: { id: session.id },
        data: { title: "Modification annulée" },
      })
      await app.emit(tx, [rolledBack])
      throw new Error("rollback de la mutation")
    }),
    /rollback de la mutation/
  )
  assert.equal(
    await app.db.notification.count({
      where: { dedupeKey: rolledBack.dedupeKey },
    }),
    0
  )
  assert.equal(
    (await app.db.meeting.findUniqueOrThrow({ where: { id: session.id } }))
      .title,
    session.title
  )
})

it("crée une occurrence par renvoi et annule auprès du destinataire convoqué après retrait", async () => {
  const session = await meeting()
  const participant = await addParticipant(session.id, "membre")
  const path = `/api/v1/meetings/${session.id}`
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await app.invite(
      request(`${path}/invitations`, "POST", "secretaire"),
      context(session.id)
    )
    assert.equal(result.status, 200, await result.clone().text())
  }
  const invitations = await app.db.notification.findMany({
    where: { targetId: session.id, kind: "CONVOCATION" },
  })
  assert.equal(invitations.length, 2)
  assert.equal(new Set(invitations.map(({ dedupeKey }) => dedupeKey)).size, 2)
  for (const invitation of invitations)
    assert.equal((await withdraw("membre", invitation.id)).status, 204)
  await app.db.meetingParticipant.delete({ where: { id: participant.id } })

  const result = await app.cancel(
    request(`${path}/cancel`, "POST", "secretaire"),
    context(session.id)
  )
  assert.equal(result.status, 200, await result.clone().text())
  const cancellations = await app.db.notification.findMany({
    where: { targetId: session.id, kind: "REUNION_ANNULEE" },
  })
  assert.deepEqual(
    cancellations.map(({ recipientAccountId }) => recipientAccountId),
    [account("membre")]
  )
  assert.equal(
    (
      await json<NotificationDetailDto>(
        await detail("membre", cancellations[0].id)
      )
    ).data.target,
    null
  )
})

it("cible les rôles des événements PV avec déduplication par occurrence", async () => {
  const session = await meeting()
  const minutes = await app.db.meetingMinutes.create({
    data: { meetingId: session.id, reference: `PV-${randomUUID()}` },
  })
  for (const event of ["submitted", "returned", "signed"] as const) {
    const payload = { event, minutesId: minutes.id, occurrence: "version-1" }
    assert.equal(
      await app.transaction((tx) => app.emitMinutesNotifications(tx, payload)),
      event === "signed" ? 2 : 1
    )
    assert.equal(
      await app.transaction((tx) => app.emitMinutesNotifications(tx, payload)),
      0
    )
  }
  const sent = await app.db.notification.findMany({
    where: { targetType: "MINUTES", targetId: minutes.id },
  })
  assert.deepEqual(
    new Map(
      sent.map(({ kind, recipientAccountId }) => [kind, recipientAccountId])
    ),
    new Map([
      ["PV_SIGNATURE", account("president")],
      ["PV_CORRECTION", account("secretaire")],
      ["PV_SIGNE", account("secretaire")],
      ["PV_ARCHIVES", account("archives")],
    ])
  )
  const archivist = sent.find(({ kind }) => kind === "PV_ARCHIVES")!
  assert.equal(
    (await json<NotificationDetailDto>(await detail("archives", archivist.id)))
      .data.target,
    null
  )
})

it("rappelle les réunions dans les 24 h et signale les actions ouvertes à partir du retard à Alger", async () => {
  const upcoming = await meeting("2037-06-11", "00:00:00")
  const later = await meeting("2037-06-11", "00:01:00")
  const started = await meeting("2037-06-09", "23:00:00")
  await addParticipant(upcoming.id, "membre")
  await addParticipant(later.id, "membre")
  await addParticipant(started.id, "membre")
  await addParticipant(upcoming.id, "yanis")
  const due = await action("membre", "2037-06-11")
  const laterDue = await action("membre", "2037-06-12")
  const done = await action("membre", "2037-06-11", "DONE")
  const inactiveAssignee = await action("yanis", "2037-06-11")
  await app.db.account.update({
    where: { id: account("yanis") },
    data: { isActive: false },
  })
  const atBoundary = new Date("2037-06-09T23:00:00.000Z")
  const targetIds = [
    upcoming.id,
    later.id,
    started.id,
    due.id,
    laterDue.id,
    done.id,
    inactiveAssignee.id,
  ]
  const read = () =>
    app.db.notification.findMany({
      where: { targetId: { in: targetIds } },
      orderBy: { kind: "asc" },
    })
  try {
    await app.runNotificationReminders(new Date(atBoundary.getTime() - 1))
    assert.equal((await read()).length, 0)
    await app.runNotificationReminders(atBoundary)
    const first = await read()
    assert.deepEqual(
      first.map(({ kind }) => kind),
      ["RAPPEL_REUNION"]
    )
    assert.ok(
      first.every(
        ({ recipientAccountId }) => recipientAccountId === account("membre")
      )
    )
    // Un rappel retiré reste dédupliqué même lors d'un nouveau passage.
    const reminder = first.find(({ kind }) => kind === "RAPPEL_REUNION")!
    assert.equal((await withdraw("membre", reminder.id)).status, 204)
    const retry = await app.runNotificationReminders(atBoundary)
    assert.equal(retry.meetingRemindersCreated, 0)
    assert.equal(retry.actionNoticesCreated, 0)
    await app.runNotificationReminders(new Date("2037-06-11T22:59:59.999Z"))
    assert.equal(
      (await read()).some(({ category }) => category === "ACTIONS"),
      false
    )
    const afterDeadline = new Date("2037-06-11T23:00:00.000Z")
    await app.runNotificationReminders(afterDeadline)
    assert.equal(
      (await app.runNotificationReminders(afterDeadline)).actionNoticesCreated,
      0
    )
    const actionNotices = (await read()).filter(
      ({ category }) => category === "ACTIONS"
    )
    assert.deepEqual(
      actionNotices.map(({ kind, targetId, recipientAccountId }) => ({
        kind,
        targetId,
        recipientAccountId,
      })),
      [
        {
          kind: "ACTION_EN_RETARD",
          targetId: due.id,
          recipientAccountId: account("membre"),
        },
      ]
    )
    assert.equal(
      (await read()).filter(({ targetId }) => targetId === upcoming.id).length,
      1
    )
  } finally {
    await app.db.account.update({
      where: { id: account("yanis") },
      data: { isActive: true },
    })
  }
})

it("revalide les candidats après annulation, achèvement et réattribution concurrents", async () => {
  const session = await meeting("2038-06-10")
  await addParticipant(session.id, "membre")
  const completed = await action("membre", "2038-06-09")
  const reassigned = await action("membre", "2038-06-09")
  const now = new Date("2038-06-10T10:30:00Z")
  let job: ReturnType<typeof app.runNotificationReminders> | undefined
  await app.transaction(async (tx) => {
    await tx.meeting.update({
      where: { id: session.id },
      data: { status: "CANCELLED" },
    })
    const { _max } = await tx.committeeAction.aggregate({
      where: { status: "DONE" },
      _max: { sortOrder: true },
    })
    await tx.committeeAction.update({
      where: { id: completed.id },
      data: { status: "DONE", sortOrder: (_max.sortOrder ?? -1) + 1 },
    })
    await tx.committeeAction.update({
      where: { id: reassigned.id },
      data: { assigneeMemberId: member("yanis") },
    })

    job = app.runNotificationReminders(now)
    // Laisser la découverte voir les états précédents et atteindre le verrou.
    for (let attempt = 0; attempt < 100; attempt++) {
      const [row] = await tx.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM pg_locks
          WHERE locktype = 'advisory' AND NOT granted
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
        ) AS waiting
      `
      if (row.waiting) return
      await setTimeout(20)
    }
    assert.fail("Le job ne s’est pas mis en attente sur le verrou du comité.")
  })
  await job
  const rows = await app.db.notification.findMany({
    where: { targetId: { in: [session.id, completed.id, reassigned.id] } },
    select: { recipientAccountId: true, targetId: true, kind: true },
  })
  assert.deepEqual(rows, [
    {
      recipientAccountId: account("yanis"),
      targetId: reassigned.id,
      kind: "ACTION_EN_RETARD",
    },
  ])
})

it("conserve la purge des sessions dans la maintenance", async () => {
  const now = new Date("2025-03-03T00:00:00Z")
  const expired = await app.db.accountSession.create({
    data: {
      accountId: account("membre"),
      tokenHash: randomUUID().replaceAll("-", "").repeat(2),
      createdAt: date("2025-03-01"),
      expiresAt: now,
    },
  })
  const valid = await app.db.accountSession.create({
    data: {
      accountId: account("membre"),
      tokenHash: randomUUID().replaceAll("-", "").repeat(2),
      createdAt: date("2025-03-01"),
      expiresAt: date("2025-03-04"),
    },
  })
  const result = await app.runMaintenance(now)
  assert.equal(result.ranAt, now.toISOString())
  assert.ok(result.expiredSessionsDeleted >= 1)
  assert.equal(
    await app.db.accountSession.findUnique({ where: { id: expired.id } }),
    null
  )
  assert.ok(await app.db.accountSession.findUnique({ where: { id: valid.id } }))
})
