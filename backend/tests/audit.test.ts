import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, it } from "node:test"

import type { AuditEventDto, AuditFiltersDto } from "../modules/audit/audit.dto"

import { provision, runPnpm } from "../../tests/database/environment"

const origin = "http://localhost:3000"
const auditPath = "/api/v1/audit-events"
const filtersPath = `${auditPath}/filters`
const users = [
  "admin",
  "president",
  "secretaire",
  "archives",
  "membre",
] as const
type User = (typeof users)[number]
const accounts = new Map<User, { id: string; cookie: string }>()
let app: Awaited<ReturnType<typeof loadBackend>>
let emptyJournal: Page

type Page = {
  data: AuditEventDto[]
  page: { number: number; size: number; total: number }
}

async function loadBackend() {
  const [
    audit,
    filters,
    auth,
    seats,
    seat,
    members,
    member,
    mandates,
    mandate,
    meeting,
    proposals,
    vote,
    thresholds,
    db,
    transaction,
    service,
    password,
  ] = await Promise.all([
    import("@/app/api/v1/audit-events/route"),
    import("@/app/api/v1/audit-events/filters/route"),
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/seats/route"),
    import("@/app/api/v1/seats/[id]/route"),
    import("@/app/api/v1/members/route"),
    import("@/app/api/v1/members/[id]/route"),
    import("@/app/api/v1/members/[id]/mandates/route"),
    import("@/app/api/v1/mandates/[id]/route"),
    import("@/app/api/v1/meetings/[id]/route"),
    import("@/app/api/v1/agenda-proposals/[id]/route"),
    import("@/app/api/v1/ballots/[id]/my-vote/route"),
    import("@/app/api/v1/ballots/[id]/thresholds/route"),
    import("@/lib/prisma"),
    import("../db/transaction"),
    import("../modules/audit/audit.service"),
    import("../modules/auth/password"),
  ])
  return {
    audit,
    filters,
    auth,
    seats,
    seat,
    members,
    member,
    mandates,
    mandate,
    meeting,
    proposals,
    vote,
    thresholds,
    db: db.prisma,
    transaction: transaction.runInCommitteeTransaction,
    record: service.record,
    hashPassword: password.hashPassword,
  }
}

function request(
  path: string,
  method = "GET",
  cookie?: string,
  body?: unknown
) {
  const headers = new Headers({ origin })
  if (cookie) headers.set("cookie", cookie)
  if (body !== undefined) headers.set("content-type", "application/json")
  return new Request(origin + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

function ctx(id: string) {
  return { params: Promise.resolve({ id }) }
}

function asUser(user: User, path: string, method = "GET", body?: unknown) {
  return request(path, method, accounts.get(user)!.cookie, body)
}

function asAdmin(path: string, method = "GET", body?: unknown) {
  return asUser("admin", path, method, body)
}

async function data<T>(response: Response, status = 200) {
  assert.equal(response.status, status, await response.clone().text())
  return ((await response.json()) as { data: T }).data
}

async function journal(query = ""): Promise<Page> {
  const response = await app.audit.GET(asAdmin(auditPath + query))
  assert.equal(response.status, 200, await response.clone().text())
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  return response.json()
}

async function signIn(email: string, password: string) {
  const response = await app.auth.POST(
    request("/api/v1/auth/sign-in", "POST", undefined, { email, password })
  )
  assert.equal(response.status, 200, "Connexion du compte de test")
  return response.headers.getSetCookie()[0].split(";")[0]
}

before(async () => {
  const run = await provision()
  runPnpm(run, "db:migrate:deploy")
  process.env.DATABASE_URL = run.url.href
  process.env.APP_ORIGIN = origin
  process.env.TRUST_PROXY = "false"
  app = await loadBackend()
  const bootstrap = await app.db.account.create({
    data: {
      email: "audit-bootstrap@comite.test",
      passwordHash: await app.hashPassword(run.password),
      firstName: "Audit",
      lastName: "Initial",
      role: "ADMIN",
    },
  })
  const cookie = await signIn(bootstrap.email, run.password)
  const empty = await app.audit.GET(request(auditPath, "GET", cookie))
  assert.equal(empty.status, 200)
  emptyJournal = await empty.json()
  runPnpm(run, "db:seed")

  for (const user of users) {
    const email = `${user}@comite.test`
    const cookie = await signIn(email, run.password)
    const { id } = await app.db.account.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    })
    accounts.set(user, { id, cookie })
  }
})

after(async () => {
  await app?.db.$disconnect()
})

it("renvoie l'enveloppe d'un journal PostgreSQL vide", () => {
  assert.deepEqual(emptyJournal, {
    data: [],
    page: { number: 1, size: 25, total: 0 },
  })
})

it("réserve la lecture à l'administrateur actif et expose uniquement GET", async () => {
  assert.equal((await app.audit.GET(request(auditPath))).status, 401)
  assert.equal((await app.filters.GET(request(filtersPath))).status, 401)
  const cookieName = accounts.get("admin")!.cookie.split("=")[0]
  assert.equal(
    (await app.audit.GET(request(auditPath, "GET", `${cookieName}=invalide`)))
      .status,
    401
  )
  for (const user of users.filter((user) => user !== "admin")) {
    const response = await app.audit.GET(asUser(user, auditPath))
    assert.equal(response.status, 403, user)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    assert.equal(
      (await app.filters.GET(asUser(user, filtersPath))).status,
      403,
      user
    )
  }
  await journal()
  const id = accounts.get("admin")!.id
  await app.db.account.update({ where: { id }, data: { isActive: false } })
  try {
    assert.equal((await app.audit.GET(asAdmin(auditPath))).status, 401)
    assert.equal((await app.filters.GET(asAdmin(filtersPath))).status, 401)
  } finally {
    await app.db.account.update({ where: { id }, data: { isActive: true } })
  }
  assert.deepEqual(Object.keys(app.audit).sort(), ["GET"])
  assert.deepEqual(Object.keys(app.filters).sort(), ["GET"])
})

it("valide les dates, UUID, codes, paramètres et bornes de pagination", async () => {
  const invalid = [
    "?from=2032-02-30T00:00:00Z",
    "?from=2032-01-01",
    "?from=2032-01-01T00:00:00",
    "?from=2032-01-02T00:00:00Z&to=2032-01-01T00:00:00Z",
    "?from=2032-01-01T01:00:00%2B01:00&to=2032-01-01T00:00:00Z",
    "?from=2032-01-01T00:00:00%2B24:00",
    "?from=2032-01-01T00:00:00.0001Z",
    "?actorAccountId=invalid",
    "?entityType=MEETING!",
    "?operation=two%20words",
    "?page=0",
    "?page=-1",
    "?page=1.1",
    "?page=9007199254740992",
    "?pageSize=0",
    "?pageSize=101",
    "?page=1&page=2",
    "?q=texte",
  ]
  for (const query of invalid) {
    const response = await app.audit.GET(asAdmin(auditPath + query))
    assert.equal(response.status, 400, query)
    assert.equal((await response.json()).error.code, "VALIDATION_ERROR")
  }
  const far = await journal("?page=9007199254740991&pageSize=100")
  assert.equal(far.page.size, 100)
  assert.deepEqual(far.data, [])
})

it("combine les filtres, respecte les bornes exclusives et stabilise le tri à date égale", async () => {
  const from = new Date("2032-01-01T00:00:00Z")
  const to = new Date("2032-01-02T00:00:00Z")
  const later = new Date("2032-01-01T12:00:00Z")
  const actor = accounts.get("president")!.id
  const other = accounts.get("secretaire")!.id
  const event = {
    operation: "MEETING_UPDATED",
    entityType: "MEETING",
    actorAccountId: actor,
  }
  const rows = await app.db.auditEvent.createManyAndReturn({
    data: [
      { ...event, entityId: randomUUID(), occurredAt: from },
      { ...event, entityId: randomUUID(), occurredAt: from },
      { ...event, entityId: randomUUID(), occurredAt: later },
      { ...event, entityId: randomUUID(), occurredAt: to },
      {
        ...event,
        entityId: randomUUID(),
        occurredAt: from,
        operation: "MEETING_PLANNED",
      },
      {
        ...event,
        entityId: randomUUID(),
        occurredAt: from,
        actorAccountId: other,
      },
      {
        ...event,
        entityId: randomUUID(),
        occurredAt: from,
        entityType: "agenda",
      },
    ],
  })
  const ids = [
    rows[2].id,
    ...rows
      .slice(0, 2)
      .map(({ id }) => id)
      .sort()
      .reverse(),
  ]
  const query = `?from=2032-01-01T01:00:00%2B01:00&to=${to.toISOString()}&actorAccountId=${actor.toUpperCase()}&entityType=meeting&operation=MEETING_UPDATED&pageSize=2`
  const first = await journal(query)
  assert.deepEqual(first.page, { number: 1, size: 2, total: 3 })
  assert.deepEqual(
    first.data.map(({ id }) => id),
    ids.slice(0, 2)
  )
  const next = await journal(query + "&page=2")
  assert.deepEqual(next.page, { number: 2, size: 2, total: 3 })
  assert.deepEqual(
    next.data.map(({ id }) => id),
    ids.slice(2)
  )
  assert.equal((await journal(`?actorAccountId=${actor}`)).page.total, 6)
  assert.equal((await journal("?entityType=MEETING")).page.total, 6)
  assert.equal((await journal("?operation=MEETING_PLANNED")).page.total, 1)
  assert.equal((await journal(`?from=${to.toISOString()}`)).page.total, 1)
  assert.ok(
    (await journal(`?to=${from.toISOString()}`)).data.every(
      ({ occurredAt }) => occurredAt < from.toISOString()
    )
  )

  const [literal] = await app.db.auditEvent.createManyAndReturn({
    data: ["legacy_kind", "legacyXkind"].map((entityType) => ({
      entityId: randomUUID(),
      operation: "LEGACY_AUDIT",
      entityType,
    })),
  })
  const exact = await journal("?entityType=LEGACY_KIND")
  assert.deepEqual(
    exact.data.map(({ id }) => id),
    [literal.id]
  )
})

it("conserve les codes d'import, les acteurs inconnus et l'identité actuelle d'un compte désactivé", async () => {
  for (const [operation, entityType, count] of [
    ["IMPORT_HISTORICAL_DECISION", "decision", 2],
    ["IMPORT_HISTORICAL_MINUTES", "minutes", 1],
  ] as const) {
    const imported = await journal(
      `?operation=${operation}&entityType=${entityType.toUpperCase()}`
    )
    assert.equal(imported.page.total, count)
    for (const event of imported.data) {
      assert.equal(event.operation, operation)
      assert.equal(event.entityType, entityType)
      assert.equal(event.actor, null)
      assert.equal(event.actorAccountId, null)
      assert.deepEqual(event.details, { source: "frontend_fixture" })
    }
  }
  const actor = accounts.get("president")!.id
  const before = await app.db.account.findUniqueOrThrow({
    where: { id: actor },
    select: { firstName: true },
  })
  await app.db.account.update({
    where: { id: actor },
    data: { isActive: false, firstName: "NomActuel" },
  })
  try {
    const { data: actorEvents } = await journal(`?actorAccountId=${actor}`)
    assert.ok(actorEvents.length)
    assert.ok(
      actorEvents.every((row) =>
        row.actor?.currentName.startsWith("NomActuel ")
      )
    )
    assert.ok(
      actorEvents.every(
        (row) => row.actor?.currentRole === "PRESIDENT" && !row.actor.isActive
      )
    )
    assert.ok(actorEvents.every((row) => row.actor && !("email" in row.actor)))

    const response = await app.filters.GET(asAdmin(filtersPath))
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    const filters = await data<AuditFiltersDto>(response)
    const option = filters.actors.find(({ id }) => id === actor)
    assert.deepEqual(option, {
      id: actor,
      currentName: actorEvents[0].actor!.currentName,
      isActive: false,
    })
  } finally {
    await app.db.account.update({
      where: { id: actor },
      data: { ...before, isActive: true },
    })
  }
})

it("dérive les sélecteurs du journal, sans doublons de casse ni détails historiques", async () => {
  const filtered = await app.filters.GET(asAdmin(`${filtersPath}?page=1`))
  assert.equal(filtered.status, 400)
  const { actors, operations, entityTypes } = await data<AuditFiltersDto>(
    await app.filters.GET(asAdmin(filtersPath))
  )
  assert.ok(operations.includes("IMPORT_HISTORICAL_DECISION"))
  assert.equal(entityTypes.filter((code) => code === "DECISION").length, 1)
  assert.ok(entityTypes.includes("MINUTES"))
  assert.ok(
    actors.every(
      (actor) =>
        Object.keys(actor).sort().join(",") === "currentName,id,isActive"
    )
  )
})

it("filtre les données sensibles à l'écriture et dans les événements historiques", async () => {
  const restricted = {
    title: "secret-reunion",
    location: "adresse-confidentielle",
    reviewNote: "cause-confidentielle",
    passwordHash: "empreinte-secrete",
    password: "mot-de-passe-secret",
    token: "jeton-secret",
    cookie: "cookie-secret",
    storageKey: "cle-privee",
    secret: "secret-environnement",
    rawBody: { key: "corps-brut" },
    choice: "FOR",
    votes: [{ voter: "personne", choice: "AGAINST" }],
  }
  const entityId = randomUUID()
  const historical = await app.db.auditEvent.createManyAndReturn({
    data: [
      {
        operation: "MEETING_UPDATED",
        entityType: "MEETING",
        entityId,
        details: { ...restricted, participantsCount: 3 },
      },
      {
        operation: "BALLOT_VOTE_RECORDED",
        entityType: "BALLOT",
        entityId,
        details: restricted,
        actorAccountId: accounts.get("president")!.id,
      },
      {
        operation: "UNCLASSIFIED_FIXTURE",
        entityType: "BALLOT",
        entityId,
        details: restricted,
      },
    ],
  })
  const fresh = randomUUID()
  await app.transaction((tx) =>
    app.record(tx, {
      operation: "AGENDA_PROPOSAL_REJECTED",
      entityType: "AGENDA",
      entityId: fresh,
      details: { ...restricted, decision: "REJECTED", meetingId: entityId },
    })
  )
  const recorded = await app.db.auditEvent.findFirstOrThrow({
    where: { entityId: fresh },
  })
  assert.deepEqual(recorded.details, {
    decision: "REJECTED",
    meetingId: entityId,
  })
  const { data } = await journal("?pageSize=100")
  assert.deepEqual(data.find(({ id }) => id === historical[0].id)?.details, {
    participantsCount: 3,
  })
  for (const row of historical.slice(1)) {
    assert.equal(data.find(({ id }) => id === row.id)?.details, null)
  }
  const filterResponse = await app.filters.GET(asAdmin(filtersPath))
  assert.equal(filterResponse.status, 200)
  const filterBody = await filterResponse.text()
  assert.match(filterBody, /UNCLASSIFIED_FIXTURE/)
  assert.doesNotMatch(
    filterBody,
    /jeton-secret|mot-de-passe-secret|cle-privee|rawBody/
  )
  assert.deepEqual(
    (
      await app.db.auditEvent.findUniqueOrThrow({
        where: { id: historical[1].id },
      })
    ).details,
    restricted
  )
  await assert.rejects(
    app.transaction((tx) =>
      app.record(tx, {
        operation: "BALLOT_CLOSED",
        entityType: "MEETING",
        entityId: fresh,
      })
    )
  )
})

it("trace les sièges, membres et mandats seulement lors d'un changement et conserve les références supprimées", async () => {
  const label = `Siège audit ${randomUUID()}`
  const seat = await data<{ id: string }>(
    await app.seats.POST(asAdmin("/api/v1/seats", "POST", { label })),
    201
  )
  assert.equal(
    (await app.seats.POST(asAdmin("/api/v1/seats", "POST", { label }))).status,
    409
  )
  const seatPath = `/api/v1/seats/${seat.id}`
  for (const response of await Promise.all(
    Array.from({ length: 2 }, () =>
      app.seat.PATCH(
        asAdmin(seatPath, "PATCH", { label: label + " révisé" }),
        ctx(seat.id)
      )
    )
  ))
    assert.equal(response.status, 200)

  const firstMandate = {
    seatId: seat.id,
    function: "MEMBER",
    kind: "TITULAR",
    startDate: "2035-01-01",
    endDate: "2035-12-31",
  }
  const member = await data<{ id: string; mandates: { id: string }[] }>(
    await app.members.POST(
      asAdmin("/api/v1/members", "POST", {
        fullName: "Annuaire privé",
        email: `${randomUUID()}@comite.test`,
        notes: "Note confidentielle",
        mandate: firstMandate,
      })
    ),
    201
  )
  const memberPath = `/api/v1/members/${member.id}`
  for (const notes of [
    "Note confidentielle",
    "Nouvelle note privée",
    "Nouvelle note privée",
  ]) {
    await data(
      await app.member.PATCH(
        asAdmin(memberPath, "PATCH", { notes }),
        ctx(member.id)
      )
    )
  }

  const mandate = await data<{ id: string }>(
    await app.mandates.POST(
      asAdmin(memberPath + "/mandates", "POST", {
        ...firstMandate,
        startDate: "2036-01-01",
        endDate: "2036-12-31",
      }),
      ctx(member.id)
    ),
    201
  )
  for (let attempt = 0; attempt < 2; attempt++) {
    await data(
      await app.mandate.PATCH(
        asAdmin(`/api/v1/mandates/${mandate.id}`, "PATCH", {
          endDate: "2036-11-30",
        }),
        ctx(mandate.id)
      )
    )
  }
  assert.equal(
    (await app.member.DELETE(asAdmin(memberPath, "DELETE"), ctx(member.id)))
      .status,
    204
  )
  assert.equal(
    (await app.member.DELETE(asAdmin(memberPath, "DELETE"), ctx(member.id)))
      .status,
    404
  )
  assert.equal(
    await app.db.member.findUnique({ where: { id: member.id } }),
    null
  )
  assert.equal(
    await app.db.mandate.findUnique({ where: { id: mandate.id } }),
    null
  )

  const { data: events } = await journal("?pageSize=100")
  const expected = new Map([
    [seat.id, ["SEAT_CREATED", "SEAT_UPDATED"]],
    [member.id, ["MEMBER_CREATED", "MEMBER_UPDATED", "MEMBER_DELETED"]],
    [member.mandates[0].id, ["MANDATE_CREATED", "MANDATE_DELETED"]],
    [mandate.id, ["MANDATE_CREATED", "MANDATE_UPDATED", "MANDATE_DELETED"]],
  ])
  for (const [id, operations] of expected) {
    const related = events.filter(({ entityId }) => entityId === id)
    assert.deepEqual(
      related.map(({ operation }) => operation).sort(),
      operations.sort()
    )
    assert.ok(
      related.every(
        ({ actorAccountId }) => actorAccountId === accounts.get("admin")!.id
      )
    )
  }
  assert.deepEqual(
    events.find(
      ({ entityId, operation }) =>
        entityId === member.id && operation === "MEMBER_UPDATED"
    )?.details,
    { fields: ["notes"] }
  )
  assert.deepEqual(
    events.find(
      ({ entityId, operation }) =>
        entityId === mandate.id && operation === "MANDATE_UPDATED"
    )?.details,
    {
      memberId: member.id,
      seatId: seat.id,
      fields: ["endDate"],
    }
  )
})

it("annule la mutation et sa trace au rollback et journalise une fois après un retry", async () => {
  const actorAccountId = accounts.get("admin")!.id
  const entityId = randomUUID()
  await assert.rejects(
    app.transaction(async (tx) => {
      await tx.seat.create({
        data: { id: entityId, label: `Rollback ${entityId}` },
      })
      await app.record(tx, {
        actorAccountId,
        operation: "SEAT_CREATED",
        entityType: "SEAT",
        entityId,
      })
      throw new Error("rollback audit")
    }),
    /rollback audit/
  )
  assert.equal(await app.db.seat.findUnique({ where: { id: entityId } }), null)
  assert.equal(await app.db.auditEvent.count({ where: { entityId } }), 0)

  let attempts = 0
  await app.transaction(async (tx) => {
    attempts++
    await tx.seat.create({ data: { id: entityId, label: `Retry ${entityId}` } })
    await app.record(tx, {
      actorAccountId,
      operation: "SEAT_CREATED",
      entityType: "SEAT",
      entityId,
    })
    if (attempts === 1)
      throw Object.assign(new Error("retry audit"), { code: "P2034" })
  })
  assert.equal(attempts, 2)
  assert.equal(await app.db.seat.count({ where: { id: entityId } }), 1)
  assert.equal(
    await app.db.auditEvent.count({
      where: { entityId, operation: "SEAT_CREATED" },
    }),
    1
  )
})

it("journalise les mises à jour effectives de réunion et d'agenda sans ajouter de texte privé", async () => {
  const meeting = await app.db.meeting.create({
    data: {
      title: "Titre privé",
      description: "Description privée",
      location: "Salle privée",
      meetingDate: new Date("2034-02-10"),
      startTime: new Date("1970-01-01T09:00:00Z"),
      endTime: new Date("1970-01-01T10:00:00Z"),
    },
  })
  const meetingPath = `/api/v1/meetings/${meeting.id}`
  for (const title of [
    meeting.title,
    "Titre modifié privé",
    "Titre modifié privé",
    "Titre suivant privé",
  ]) {
    await data(
      await app.meeting.PATCH(
        asUser("secretaire", meetingPath, "PATCH", { title }),
        ctx(meeting.id)
      )
    )
  }
  const { memberId } = await app.db.account.findUniqueOrThrow({
    where: { id: accounts.get("secretaire")!.id },
    select: { memberId: true },
  })
  assert.ok(memberId)
  const proposal = await app.db.agendaProposal.create({
    data: {
      meetingId: meeting.id,
      authorMemberId: memberId,
      title: "Proposition privée",
    },
  })
  for (const title of [
    proposal.title,
    "Proposition révisée",
    "Proposition révisée",
  ]) {
    await data(
      await app.proposals.PATCH(
        asUser(
          "secretaire",
          `/api/v1/agenda-proposals/${proposal.id}`,
          "PATCH",
          { title }
        ),
        ctx(proposal.id)
      )
    )
  }

  const meetingEvents = await app.db.auditEvent.findMany({
    where: { entityId: meeting.id, operation: "MEETING_UPDATED" },
  })
  assert.deepEqual(
    meetingEvents.map(({ details }) => details),
    [
      { fields: ["title"], participantsCount: 0 },
      { fields: ["title"], participantsCount: 0 },
    ]
  )
  const agendaEvents = await app.db.auditEvent.findMany({
    where: { entityId: proposal.id, operation: "AGENDA_PROPOSAL_UPDATED" },
  })
  assert.deepEqual(
    agendaEvents.map(({ details }) => details),
    [{ meetingId: meeting.id, fields: ["title"] }]
  )
})

it("trace les changements effectifs d'un scrutin sans conserver les choix de vote", async () => {
  const { memberId } = await app.db.account.findUniqueOrThrow({
    where: { id: accounts.get("membre")!.id },
    select: { memberId: true },
  })
  assert.ok(memberId)
  const mandate = await app.db.mandate.findFirstOrThrow({
    where: { memberId, kind: "TITULAR" },
  })
  const meeting = await app.db.meeting.create({
    data: {
      title: "Séance de vérification",
      location: "Salle de vérification",
      meetingDate: mandate.startDate,
      startTime: new Date("1970-01-01T09:00:00Z"),
      endTime: new Date("1970-01-01T10:00:00Z"),
      status: "IN_PROGRESS",
      startedAt: new Date(),
      participants: {
        create: {
          memberId,
          mandateId: mandate.id,
          attendance: true,
          attendanceRecordedAt: new Date(),
        },
      },
    },
  })
  const decision = await app.db.decision.create({
    data: {
      meetingId: meeting.id,
      decisionDate: meeting.meetingDate,
      title: "Décision de recette",
      reference: `AUDIT-${randomUUID()}`,
    },
  })
  const ballot = await app.db.ballot.create({
    data: {
      meetingId: meeting.id,
      decisionId: decision.id,
      openedAt: new Date(),
    },
  })
  const ballotPath = `/api/v1/ballots/${ballot.id}`
  for (const quorumPercent of ["60", "65", "65.00"]) {
    await data(
      await app.thresholds.PATCH(
        asUser("president", ballotPath + "/thresholds", "PATCH", {
          quorumPercent,
        }),
        ctx(ballot.id)
      )
    )
  }
  for (const choice of ["FOR", "FOR", "AGAINST"]) {
    const saved = await data<{ choice: string }>(
      await app.vote.PUT(
        asUser("membre", ballotPath + "/my-vote", "PUT", { choice }),
        ctx(ballot.id)
      )
    )
    assert.equal(saved.choice, choice)
  }
  const voteWhere = { ballotId: ballot.id }
  assert.equal(await app.db.ballotVote.count({ where: voteWhere }), 1)
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await app.vote.DELETE(
      asUser("membre", ballotPath + "/my-vote", "DELETE"),
      ctx(ballot.id)
    )
    assert.equal(response.status, 204, await response.clone().text())
    assert.equal(response.body, null)
    assert.equal(await response.text(), "")
    assert.equal(await app.db.ballotVote.count({ where: voteWhere }), 0)
  }
  const events = await app.db.auditEvent.findMany({
    where: { entityId: ballot.id },
  })
  assert.deepEqual(
    events
      .filter(({ operation }) => operation === "BALLOT_THRESHOLDS_UPDATED")
      .map(({ details }) => details),
    [{ fields: ["quorumPercent"] }]
  )
  assert.deepEqual(
    events
      .filter(({ operation }) => operation === "BALLOT_VOTE_RECORDED")
      .map(({ details }) => details),
    [null, null]
  )
  assert.deepEqual(
    events
      .filter(({ operation }) => operation === "BALLOT_VOTE_RETRACTED")
      .map(({ details }) => details),
    [null]
  )
})
