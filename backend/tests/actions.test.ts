import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"
import type { ActionDto, KanbanColumnDto } from "../modules/actions/actions.dto"

import { provision, runPnpm } from "../../tests/database/environment"
import { isActionOverdue } from "../modules/actions/actions.dto"

const ORIGIN = "http://localhost:3000"
const ACTIONS = "/api/v1/actions"
const DUE = "2030-02-18"
const roles = [
  "president",
  "secretaire",
  "membre",
  "yanis",
  "admin",
  "archives",
] as const
type User = (typeof roles)[number]

let run: TestRun
let backend: Awaited<ReturnType<typeof loadBackend>>
const cookies = new Map<User, string>()
const accounts = new Map<User, { id: string; memberId: string | null }>()

async function loadBackend() {
  const [root, card, move, status, reminders, kanban, auth, db] =
    await Promise.all([
      import("@/app/api/v1/actions/route"),
      import("@/app/api/v1/actions/[id]/route"),
      import("@/app/api/v1/actions/[id]/move/route"),
      import("@/app/api/v1/actions/[id]/status/route"),
      import("@/app/api/v1/actions/[id]/reminders/route"),
      import("@/app/api/v1/actions/kanban/route"),
      import("@/app/api/v1/auth/sign-in/route"),
      import("@/lib/prisma"),
    ])
  return { root, card, move, status, reminders, kanban, auth, db: db.prisma }
}

function request(
  path: string,
  method: string,
  body?: unknown,
  user?: User,
  origin = ORIGIN
) {
  const headers = new Headers({ origin })
  if (user) headers.set("cookie", cookies.get(user)!)
  if (body !== undefined) headers.set("content-type", "application/json")
  return new Request(ORIGIN + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

function member(user: User) {
  const id = accounts.get(user)?.memberId
  assert.ok(id, user)
  return id
}

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const cardPath = (id: string) => `${ACTIONS}/${id}`
const bodyFor = (user: User = "membre") => ({
  title: "Préparer le suivi",
  assigneeMemberId: member(user),
  dueDate: DUE,
})

function post(user: User, body: unknown) {
  return backend.root.POST(request(ACTIONS, "POST", body, user))
}

function patch(user: User, id: string, body: unknown) {
  return backend.card.PATCH(
    request(cardPath(id), "PATCH", body, user),
    params(id)
  )
}

function read(user: User, id: string) {
  return backend.card.GET(
    request(cardPath(id), "GET", undefined, user),
    params(id)
  )
}

function status(user: User, id: string, body: unknown) {
  return backend.status.PATCH(
    request(`${cardPath(id)}/status`, "PATCH", body, user),
    params(id)
  )
}

function move(user: User, id: string, body: unknown) {
  return backend.move.POST(
    request(`${cardPath(id)}/move`, "POST", body, user),
    params(id)
  )
}

function remove(user: User, id: string) {
  return backend.card.DELETE(
    request(cardPath(id), "DELETE", undefined, user),
    params(id)
  )
}

function list(user: User, query = "") {
  return backend.root.GET(request(ACTIONS + query, "GET", undefined, user))
}

async function json<T>(response: Response, expectedStatus = 200): Promise<T> {
  assert.equal(response.status, expectedStatus, await response.clone().text())
  return response.json()
}

async function data<T>(response: Response, expectedStatus = 200): Promise<T> {
  return (await json<{ data: T }>(response, expectedStatus)).data
}

async function error(response: Response, expectedStatus: number, code: string) {
  const { error } = await json<{ error: { code: string } }>(
    response,
    expectedStatus
  )
  assert.equal(error.code, code)
}

async function create(user: User, fields = {}) {
  return data<ActionDto>(await post(user, { ...bodyFor(), ...fields }), 201)
}

async function kanban(user: User = "president") {
  return data<{ columnLimit: number; columns: KanbanColumnDto[] }>(
    await backend.kanban.GET(
      request(`${ACTIONS}/kanban`, "GET", undefined, user)
    )
  )
}

before(async () => {
  run = await provision()
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed")
  process.env.DATABASE_URL = run.url.href
  process.env.APP_ORIGIN = ORIGIN
  process.env.TRUST_PROXY = "false"
  backend = await loadBackend()
  for (const user of roles) {
    const email = `${user}@comite.test`
    const response = await backend.auth.POST(
      request("/api/v1/auth/sign-in", "POST", {
        email,
        password: run.password,
      })
    )
    assert.equal(response.status, 200, `Connexion : ${user}`)
    cookies.set(user, response.headers.getSetCookie()[0].split(";")[0])
    accounts.set(
      user,
      await backend.db.account.findUniqueOrThrow({
        where: { email },
        select: { id: true, memberId: true },
      })
    )
  }
})

after(async () => {
  await backend?.db.$disconnect()
})

it("donne les mêmes commandes de gestion au président et à la secrétaire", async () => {
  for (const user of ["president", "secretaire"] as const) {
    const card = await create(user)
    assert.equal(card.status, "TODO")
    assert.equal(card.priority, "NORMAL")
    assert.equal(card.decision, null)
    assert.equal(card.assignee.id, member("membre"))
    assert.equal(card.dueDate, DUE)
    assert.equal((await data<ActionDto>(await read(user, card.id))).id, card.id)
    const edited = await data<ActionDto>(
      await patch(user, card.id, {
        title: "Suivi révisé",
        description: "Nouvelle description",
        priority: "HIGH",
        assigneeMemberId: member("yanis"),
        dueDate: "2030-02-19",
      })
    )
    assert.equal(edited.assignee.id, member("yanis"))
    assert.equal(edited.title, "Suivi révisé")
    assert.equal(edited.description, "Nouvelle description")
    assert.equal(edited.priority, "HIGH")
    assert.equal(edited.dueDate, "2030-02-19")
    assert.equal(
      (await data<ActionDto>(await status(user, card.id, { status: "DONE" })))
        .status,
      "DONE"
    )
    const moved = await data<ActionDto>(
      await move(user, card.id, { status: "TODO", position: 0 })
    )
    assert.equal(moved.sortOrder, 0)
    assert.equal(moved.status, "TODO")
    const deleted = await remove(user, card.id)
    assert.equal(deleted.status, 204)
    assert.equal(await deleted.text(), "")
    await error(await read(user, card.id), 404, "NOT_FOUND")
  }
})

it("applique les droits par objet, l’origine, la session et les schémas stricts", async () => {
  const card = await create("secretaire", { dueDate: "2020-02-18" })
  assert.equal(
    (await data<ActionDto>(await read("membre", card.id))).overdue,
    true
  )
  const done = await data<ActionDto>(
    await status("membre", card.id, { status: "DONE" })
  )
  assert.equal(done.status, "DONE")
  assert.equal(done.overdue, false)
  assert.equal(
    (await kanban()).columns
      .find((column) => column.status === "DONE")
      ?.cards.at(-1)?.id,
    card.id
  )
  await error(
    await patch("membre", card.id, { dueDate: DUE }),
    403,
    "FORBIDDEN"
  )
  await error(
    await move("membre", card.id, { status: "DONE", position: 0 }),
    403,
    "FORBIDDEN"
  )
  await error(await remove("membre", card.id), 403, "FORBIDDEN")
  await error(await post("membre", bodyFor()), 403, "FORBIDDEN")
  await error(await read("yanis", card.id), 404, "NOT_FOUND")
  await error(
    await status("yanis", card.id, { status: "TODO" }),
    404,
    "NOT_FOUND"
  )
  assert.deepEqual(await data<ActionDto[]>(await list("archives")), [])
  assert.ok(
    (await kanban("archives")).columns.every(({ cards }) => cards.length === 0)
  )
  await error(await post("archives", bodyFor()), 403, "FORBIDDEN")
  await error(await read("archives", card.id), 404, "NOT_FOUND")

  assert.equal(
    (await data<ActionDto>(await read("admin", card.id))).status,
    "DONE"
  )
  assert.ok(
    (await data<ActionDto[]>(await list("admin", "?status=DONE"))).some(
      ({ id }) => id === card.id
    )
  )
  assert.ok(
    (await kanban("admin")).columns
      .find(({ status }) => status === "DONE")
      ?.cards.some(({ id }) => id === card.id)
  )
  await error(await post("admin", bodyFor()), 403, "FORBIDDEN")
  await error(await patch("admin", card.id, { dueDate: DUE }), 403, "FORBIDDEN")
  await error(
    await status("admin", card.id, { status: "TODO" }),
    403,
    "FORBIDDEN"
  )
  await error(
    await move("admin", card.id, { status: "TODO", position: 0 }),
    403,
    "FORBIDDEN"
  )
  await error(await remove("admin", card.id), 403, "FORBIDDEN")
  await error(
    await backend.root.GET(request(ACTIONS, "GET")),
    401,
    "UNAUTHENTICATED"
  )
  await error(
    await backend.root.POST(
      request(ACTIONS, "POST", bodyFor(), "president", "https://other.test")
    ),
    403,
    "ORIGIN_FORBIDDEN"
  )
  await error(await read("president", "invalide"), 400, "VALIDATION_ERROR")
  await error(
    await post("president", { ...bodyFor(), dueDate: "2026-02-29" }),
    400,
    "VALIDATION_ERROR"
  )
  await error(await patch("president", card.id, {}), 400, "VALIDATION_ERROR")
  await error(
    await patch("president", card.id, { sortOrder: 3 }),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await status("membre", card.id, { status: "DONE", sortOrder: 3 }),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await status("membre", card.id, { status: "INVALID" }),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await move("president", card.id, { status: "DONE", position: 1.5 }),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await backend.card.DELETE(
      request(cardPath(card.id), "DELETE", {}, "president"),
      params(card.id)
    ),
    400,
    "VALIDATION_ERROR"
  )
})

it("valide l’adoption et les dates après chaque édition, y compris sans quorum", async () => {
  const adopted = await backend.db.decision.findUniqueOrThrow({
    where: { reference: "DEC-2026-001" },
  })
  const rejected = await backend.db.decision.findUniqueOrThrow({
    where: { reference: "DEC-2026-005" },
  })
  const date = adopted.decisionDate.toISOString().slice(0, 10)
  const card = await create("president", {
    decisionId: adopted.id,
    dueDate: date,
  })
  assert.equal(card.decision?.id, adopted.id)
  assert.equal(card.decision?.decisionDate, date)
  assert.equal(card.decision?.status, "ADOPTED")
  const tooEarly = "2026-11-03"
  await error(
    await post("president", {
      ...bodyFor(),
      decisionId: adopted.id,
      dueDate: tooEarly,
    }),
    422,
    "ACTION_DUE_BEFORE_DECISION"
  )
  await error(
    await patch("president", card.id, { dueDate: tooEarly }),
    422,
    "ACTION_DUE_BEFORE_DECISION"
  )
  await error(
    await patch("president", card.id, { decisionId: rejected.id }),
    422,
    "ACTION_DECISION_NOT_ADOPTED"
  )
  const autonomous = await data<ActionDto>(
    await patch("president", card.id, { decisionId: null, dueDate: tooEarly })
  )
  assert.equal(autonomous.decision, null)
  await error(
    await patch("president", card.id, { decisionId: adopted.id }),
    422,
    "ACTION_DUE_BEFORE_DECISION"
  )
  await error(
    await patch("president", card.id, { assigneeMemberId: randomUUID() }),
    404,
    "NOT_FOUND"
  )
  await error(
    await patch("president", card.id, { decisionId: randomUUID() }),
    404,
    "NOT_FOUND"
  )

  const pending = await backend.db.decision.create({
    data: {
      meetingId: adopted.meetingId,
      reference: "DEC-TEST-ACTIONS-SANS-QUORUM",
      title: "Décision sans quorum",
      decisionDate: adopted.decisionDate,
    },
  })
  await backend.db.$transaction(async (tx) => {
    const ballot = await tx.ballot.create({
      data: { decisionId: pending.id, meetingId: pending.meetingId },
    })
    await tx.ballotResult.create({
      data: {
        ballotId: ballot.id,
        quorumPercent: 60,
        majorityPercent: 50,
        ruleVersion: "v1",
        activeSeatCount: 5,
        representedSeatCount: 2,
        quorumMinSeats: 3,
        participationPercent: 40,
        forCount: 2,
        againstCount: 0,
        abstainCount: 0,
        votesCast: 2,
        uncastCount: 0,
        expressedCount: 2,
        snapshotVersion: 1,
        quorumReached: false,
        outcome: "QUORUM_NOT_REACHED",
        representationSnapshot: [],
        presenceSnapshot: [],
      },
    })
    await tx.ballot.update({
      where: { id: ballot.id },
      data: { state: "CLOSED", closedAt: new Date() },
    })
  })
  for (const decision of [rejected, pending]) {
    await error(
      await post("secretaire", { ...bodyFor(), decisionId: decision.id }),
      422,
      "ACTION_DECISION_NOT_ADOPTED"
    )
  }
})

it("applique droits et filtres avant le total et masque une décision hors périmètre", async () => {
  const dueDate = "2031-02-18"
  const first = await create("secretaire", { dueDate })
  await create("secretaire", { dueDate })
  await create("secretaire", { dueDate, status: "DONE" })
  await create("secretaire", { dueDate, assigneeMemberId: member("yanis") })
  const query = `?status=TODO&assigneeMemberId=${member("membre")}&dueFrom=${dueDate}&dueTo=${dueDate}&pageSize=1`
  const result = await json<{
    data: ActionDto[]
    page: { total: number; size: number; number: number }
  }>(await list("membre", query))
  assert.deepEqual(result.page, { total: 2, size: 1, number: 1 })
  assert.deepEqual(
    result.data.map(({ id }) => id),
    [first.id]
  )
  const next = await data<ActionDto[]>(await list("membre", query + "&page=2"))
  assert.equal(next.length, 1)
  assert.notEqual(next[0].id, first.id)
  assert.deepEqual(await data<ActionDto[]>(await list("yanis", query)), [])
  for (const invalid of [
    "?status=INVALID",
    "?pageSize=101",
    "?page=1e2",
    "?page=1&page=2",
    "?dueFrom=2031-02-19&dueTo=2031-02-18",
    "?sortOrder=0",
  ]) {
    await error(await list("president", invalid), 400, "VALIDATION_ERROR")
  }

  const meeting = await backend.db.meeting.create({
    data: {
      title: "Séance sans invitations",
      meetingDate: new Date("2030-01-01"),
      startTime: new Date("1970-01-01T10:00:00Z"),
      endTime: new Date("1970-01-01T11:00:00Z"),
      location: "Salle du comité",
    },
  })
  const decision = await backend.db.decision.create({
    data: {
      meetingId: meeting.id,
      reference: "DEC-TEST-ACTIONS",
      title: "Décision confidentielle",
      decisionDate: meeting.meetingDate,
      status: "ADOPTED",
      finalSource: "HISTORICAL_IMPORT",
    },
  })
  const linked = await create("president", { decisionId: decision.id })
  assert.equal(
    (await data<ActionDto>(await read("membre", linked.id))).decision,
    null
  )
  assert.deepEqual(
    await data<ActionDto[]>(await list("membre", `?decisionId=${decision.id}`)),
    []
  )
  assert.equal(
    (
      await data<ActionDto[]>(
        await list("secretaire", `?decisionId=${decision.id}`)
      )
    )[0]?.id,
    linked.id
  )
})

it("sérialise des déplacements concurrents et normalise les rangs des colonnes", async () => {
  const a = await create("president")
  const b = await create("secretaire", { status: "IN_PROGRESS" })
  const moved = await Promise.all([
    move("president", a.id, { status: "IN_PROGRESS", position: 0 }),
    move("secretaire", b.id, { status: "TODO", position: 0 }),
  ])
  const [updatedA, updatedB] = await Promise.all(
    moved.map((response) => data<ActionDto>(response))
  )
  assert.equal(updatedA.status, "IN_PROGRESS")
  assert.equal(updatedB.status, "TODO")
  const { columns } = await kanban()
  for (const { complete, cards } of columns) {
    assert.equal(complete, true)
    assert.deepEqual(
      cards.map(({ sortOrder }) => sortOrder),
      cards.map((_, index) => index)
    )
  }
  assert.equal(
    columns.find(({ status }) => status === "IN_PROGRESS")?.cards[0]?.id,
    a.id
  )
  assert.equal(
    columns.find(({ status }) => status === "TODO")?.cards[0]?.id,
    b.id
  )
  await error(
    await move("secretaire", b.id, { status: "IN_PROGRESS", position: 1000 }),
    409,
    "ACTION_ORDER_CONFLICT"
  )
  assert.deepEqual((await kanban()).columns, columns)
})

it("journalise la réattribution et émet les avis actifs avec un contenu minimal", async () => {
  const card = await create("secretaire")
  await data<ActionDto>(
    await patch("secretaire", card.id, { dueDate: "2030-02-19" })
  )
  const before = await backend.db.notification.findMany({
    where: { targetId: card.id },
  })
  assert.deepEqual(
    new Set(before.map(({ kind }) => kind)),
    new Set(["ACTION_ATTRIBUEE", "ACTION_ECHEANCE_MODIFIEE"])
  )
  assert.ok(
    before.every(
      ({ recipientAccountId }) =>
        recipientAccountId === accounts.get("membre")?.id
    )
  )

  await data<ActionDto>(
    await patch("president", card.id, { assigneeMemberId: member("yanis") })
  )
  await data<ActionDto>(
    await patch("president", card.id, { assigneeMemberId: member("yanis") })
  )
  const audit = await backend.db.auditEvent.findMany({
    where: { entityId: card.id, operation: "ACTION_REASSIGNED" },
  })
  assert.equal(audit.length, 1)
  assert.equal(audit[0].actorAccountId, accounts.get("president")?.id)
  const notices = await backend.db.notification.findMany({
    where: { kind: "ACTION_REATTRIBUEE" },
  })
  const received = notices.find(
    ({ recipientAccountId, targetId }) =>
      recipientAccountId === accounts.get("yanis")?.id && targetId === card.id
  )
  assert.ok(received?.dedupeKey)
  const former = notices.find(
    ({ dedupeKey, recipientAccountId }) =>
      dedupeKey === received.dedupeKey &&
      recipientAccountId === accounts.get("membre")?.id
  )
  assert.ok(former)
  assert.equal(former.targetId, null)
  assert.equal(former.senderAccountId, null)
  assert.ok(!JSON.stringify(former).includes(card.title))

  const accountless = await backend.db.member.create({
    data: {
      fullName: "Responsable sans compte",
      email: "sans-compte@comite.test",
    },
  })
  const silent = await create("secretaire", {
    assigneeMemberId: accountless.id,
  })
  assert.equal(silent.assignee.id, accountless.id)
  const done = await create("secretaire", { status: "DONE" })
  await data<ActionDto>(
    await patch("secretaire", done.id, { dueDate: "2030-03-01" })
  )
  assert.equal(
    await backend.db.notification.count({
      where: { targetId: { in: [silent.id, done.id] } },
    }),
    0
  )
})

it("protège une action capturée après dissociation et après archivage du PV", async () => {
  const minutes = await backend.db.meetingMinutes.findFirstOrThrow({
    where: { status: "SIGNED" },
  })
  const capture = minutes.officialSnapshot as { actions: { id: string }[] }
  assert.ok(capture.actions.length > 0)
  const id = capture.actions[0].id
  await error(await remove("president", id), 409, "ACTION_PROTECTED_BY_MINUTES")
  const card = await data<ActionDto>(
    await patch("secretaire", id, { decisionId: null, dueDate: DUE })
  )
  assert.equal(card.decision, null)
  await data<ActionDto>(await status("president", id, { status: "DONE" }))
  await error(
    await remove("secretaire", id),
    409,
    "ACTION_PROTECTED_BY_MINUTES"
  )
  await backend.db.meetingMinutes.update({
    where: { id: minutes.id },
    data: {
      status: "ARCHIVED",
      archivedAt: new Date(),
      updatedAt: new Date(),
      version: { increment: 1 },
      archivedByAccountId: accounts.get("archives")?.id,
    },
  })
  await error(
    await remove("secretaire", id),
    409,
    "ACTION_PROTECTED_BY_MINUTES"
  )
  await data<ActionDto>(
    await patch("president", id, { title: "Suivi après archivage" })
  )
  assert.deepEqual(
    (
      await backend.db.meetingMinutes.findUniqueOrThrow({
        where: { id: minutes.id },
      })
    ).officialSnapshot,
    capture
  )
})

it("borne la projection et départage les rangs existants par UUID", async () => {
  const current = (await kanban()).columns.find(
    ({ status }) => status === "DONE"
  )!.cards.length
  const rows = Array.from({ length: 101 - current }, () => ({
    id: randomUUID(),
    title: "Carte historique avec rang identique",
    dueDate: new Date(DUE),
    assigneeMemberId: member("membre"),
    status: "DONE" as const,
    sortOrder: 10_000,
  }))
  await backend.db.committeeAction.createMany({ data: rows })
  const board = await kanban()
  const done = board.columns.find(({ status }) => status === "DONE")!
  assert.equal(board.columnLimit, 100)
  assert.equal(done.cards.length, 100)
  assert.equal(done.complete, false)
  assert.deepEqual(
    done.cards.slice(current).map(({ id }) => id),
    rows
      .map(({ id }) => id)
      .sort()
      .slice(0, -1)
  )
})

it("dérive le retard à minuit à Alger, sauf pour DONE", () => {
  const due = "2026-11-04"
  assert.equal(
    isActionOverdue("TODO", due, new Date("2026-11-04T22:59:59.999Z")),
    false
  )
  assert.equal(
    isActionOverdue("IN_PROGRESS", due, new Date("2026-11-04T23:00:00.000Z")),
    true
  )
  assert.equal(
    isActionOverdue("DONE", due, new Date("2026-11-04T23:00:00.000Z")),
    false
  )
})

it("réserve le rappel manuel au suivi des actions avant retard et cible le responsable actuel", async () => {
  const dueDate = new Date(Date.now() + 2 * 86_400_000)
    .toISOString()
    .slice(0, 10)
  const action = await create("secretaire", { dueDate })
  await data<ActionDto>(
    await patch("secretaire", action.id, { assigneeMemberId: member("yanis") })
  )
  const send = (user: User, id: string) =>
    backend.reminders.POST(
      request(`${cardPath(id)}/reminders`, "POST", undefined, user),
      params(id)
    )

  assert.equal((await send("yanis", action.id)).status, 403)
  assert.equal((await send("secretaire", action.id)).status, 204)
  await data<ActionDto>(await status("yanis", action.id, { status: "DONE" }))
  await error(
    await send("president", action.id),
    409,
    "ACTION_REMINDER_NOT_ALLOWED"
  )
  const overdue = await create("president", { dueDate: "2020-01-01" })
  await error(
    await send("president", overdue.id),
    409,
    "ACTION_REMINDER_NOT_ALLOWED"
  )

  const reminders = await backend.db.notification.findMany({
    where: { kind: "RAPPEL_ACTION", targetId: { in: [action.id, overdue.id] } },
    select: { recipientAccountId: true, targetId: true, detail: true },
  })
  assert.deepEqual(reminders, [
    {
      recipientAccountId: accounts.get("yanis")?.id,
      targetId: action.id,
      detail: `Échéance : ${dueDate}.`,
    },
  ])
  assert.equal(
    await backend.db.auditEvent.count({
      where: { entityId: action.id, operation: "ACTION_REMINDER_SENT" },
    }),
    1
  )
})

it("signale une capture historique sans UUID sans autoriser la suppression", async () => {
  const card = await create("president")
  const meeting = await backend.db.meeting.findFirstOrThrow({
    where: { minutes: null },
  })
  await backend.db.meetingMinutes.create({
    data: {
      meetingId: meeting.id,
      reference: "PV-HISTORIQUE-SANS-UUID",
      status: "SIGNED",
      snapshotVersion: 1,
      officialSnapshot: { actions: [{ title: "Action historique" }] },
    },
  })
  await error(
    await remove("president", card.id),
    409,
    "ACTION_MINUTES_SNAPSHOT_UNRESOLVED"
  )
  assert.equal(
    (await data<ActionDto>(await read("president", card.id))).id,
    card.id
  )
})
