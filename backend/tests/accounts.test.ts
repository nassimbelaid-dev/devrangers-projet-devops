import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, beforeEach, describe, it } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

import type { AccountDto } from "@backend/modules/accounts/accounts.dto"
import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

const ORIGIN = "http://localhost:3000"
const ACCOUNTS = "/api/v1/accounts"
const ADMIN = "admin@comite.test"
const MEMBER = "membre@comite.test"

let run: TestRun
let backend: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [
    accounts,
    account,
    status,
    signIn,
    me,
    rateLimit,
    env,
    password,
    tx,
    { prisma },
  ] = await Promise.all([
    import("@/app/api/v1/accounts/route"),
    import("@/app/api/v1/accounts/[id]/route"),
    import("@/app/api/v1/accounts/[id]/status/route"),
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/app/api/v1/me/route"),
    import("@backend/modules/auth/rate-limit"),
    import("@backend/config/env"),
    import("@backend/modules/auth/password"),
    import("@backend/db/transaction"),
    import("@/lib/prisma"),
  ])
  env.resetEnvCache()
  return {
    accounts,
    account,
    status,
    signIn,
    me,
    rateLimit,
    password,
    tx,
    prisma,
  }
}

type Options = RequestInit & { cookie?: string; origin?: string | null }

function request(path: string, options: Options = {}) {
  const { cookie, origin, ...init } = options
  const headers = new Headers(init.headers)
  if (init.method && init.method !== "GET" && origin !== null) {
    headers.set("origin", origin ?? ORIGIN)
  }
  if (cookie) headers.set("cookie", cookie)
  return new Request(ORIGIN + path, { ...init, headers })
}

function json(
  method: string,
  body: unknown,
  cookie?: string,
  origin?: string | null
): Options {
  return {
    method,
    cookie,
    origin,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }
}

function login(email: string, password = run.password) {
  return backend.signIn.POST(
    request("/api/v1/auth/sign-in", json("POST", { email, password }))
  )
}

async function signIn(email = ADMIN) {
  const response = await login(email)
  assert.equal(response.status, 200)
  const cookie = response.headers.getSetCookie()[0]?.split(";")[0]
  assert.ok(cookie)
  return cookie
}

const context = (id: string) => ({ params: Promise.resolve({ id }) })
const list = (cookie?: string, query = "") =>
  backend.accounts.GET(request(ACCOUNTS + query, { cookie }))
const get = (id: string, cookie?: string) =>
  backend.account.GET(request(`${ACCOUNTS}/${id}`, { cookie }), context(id))
const create = (body: unknown, cookie?: string, origin?: string | null) =>
  backend.accounts.POST(request(ACCOUNTS, json("POST", body, cookie, origin)))
const patch = (
  id: string,
  body: unknown,
  cookie?: string,
  origin?: string | null
) =>
  backend.account.PATCH(
    request(`${ACCOUNTS}/${id}`, json("PATCH", body, cookie, origin)),
    context(id)
  )
const status = (
  id: string,
  body: unknown,
  cookie?: string,
  origin?: string | null
) =>
  backend.status.PATCH(
    request(`${ACCOUNTS}/${id}/status`, json("PATCH", body, cookie, origin)),
    context(id)
  )
const me = (cookie: string) => backend.me.GET(request("/api/v1/me", { cookie }))

const account = (email: string) =>
  backend.prisma.account.findUniqueOrThrow({ where: { email } })
const sessionCount = (accountId: string) =>
  backend.prisma.accountSession.count({ where: { accountId } })
const events = (entityId: string) =>
  backend.prisma.auditEvent.findMany({
    where: { entityType: "account", entityId },
  })
const auditCount = () =>
  backend.prisma.auditEvent.count({ where: { entityType: "account" } })

function input(overrides: Record<string, unknown> = {}) {
  return {
    firstName: "Jeanne",
    lastName: "Martin",
    email: `compte-${randomUUID()}@example.test`,
    role: "ADMIN",
    password: run.password,
    ...overrides,
  }
}

function member() {
  return backend.prisma.member.create({
    data: {
      fullName: "Membre de recette",
      email: `membre-${randomUUID()}@example.test`,
    },
  })
}

async function fixture(
  overrides: Partial<
    Pick<
      Awaited<ReturnType<typeof account>>,
      "role" | "memberId" | "isActive" | "firstName" | "lastName"
    >
  > = {}
) {
  return backend.prisma.account.create({
    data: {
      firstName: "Jeanne",
      lastName: "Martin",
      role: "ADMIN",
      email: `fixture-${randomUUID()}@example.test`,
      passwordHash: (await account(ADMIN)).passwordHash,
      ...overrides,
    },
  })
}

function assertPublic(dto: AccountDto) {
  assert.deepEqual(Object.keys(dto).sort(), [
    "email",
    "firstName",
    "id",
    "isActive",
    "lastName",
    "member",
    "role",
  ])
  if (dto.member !== null)
    assert.deepEqual(Object.keys(dto.member).sort(), ["fullName", "id"])
}

async function expectData(
  response: Response,
  expectedStatus = 200
): Promise<AccountDto> {
  assert.equal(response.status, expectedStatus)
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  const body = await response.json()
  assert.deepEqual(Object.keys(body), ["data"])
  assertPublic(body.data)
  return body.data
}

async function expectError(
  response: Response,
  expectedStatus: number,
  code: string
) {
  assert.equal(response.status, expectedStatus)
  const body = await response.json()
  assert.deepEqual(Object.keys(body), ["error"])
  assert.equal(body.error.code, code)
  assert.equal(body.error.requestId, response.headers.get("x-request-id"))
  assert.match(body.error.requestId, /^[a-f0-9-]{36}$/)
  assert.equal(typeof body.error.message, "string")
  for (const issue of body.error.details ?? []) {
    assert.deepEqual(Object.keys(issue), ["path", "issue"])
  }
  return body
}

before(async () => {
  run = await provision()
  assert.match(run.url.pathname, /^\/comite_scientifique_test_[0-9a-f]{16}$/)
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed")
  process.env.DATABASE_URL = run.url.href
  process.env.APP_ORIGIN = ORIGIN
  process.env.TRUST_PROXY = "false"
  process.env.SESSION_TTL_SECONDS = "43200"
  process.env.LOGIN_MAX_ATTEMPTS = "10"
  process.env.LOGIN_WINDOW_SECONDS = "900"
  process.env.SCRYPT_MAX_CONCURRENCY = "2"
  backend = await loadBackend()
})

beforeEach(async () => {
  backend.rateLimit.resetLoginRateLimits()
  await backend.prisma.accountSession.deleteMany()
})

after(async () => {
  await backend?.prisma.$disconnect()
})

describe("permissions et sécurité HTTP", () => {
  async function expectAllRoutesRefused(
    cookie: string | undefined,
    expectedStatus: number,
    code: string
  ) {
    const { id } = await account(ADMIN)
    const before = await auditCount()
    for (const response of [
      await list(cookie),
      await get(id, cookie),
      await create(input(), cookie),
      await patch(id, { firstName: "Interdit" }, cookie),
      await status(id, { isActive: false }, cookie),
    ]) {
      await expectError(response, expectedStatus, code)
    }
    assert.equal(await auditCount(), before)
  }

  for (const [role, email] of [
    ["PRESIDENT", "president@comite.test"],
    ["SECRETARY", "secretaire@comite.test"],
    ["ARCHIVIST", "archives@comite.test"],
    ["MEMBER", MEMBER],
  ]) {
    it(`refuse les cinq routes au rôle ${role}`, async () => {
      assert.equal((await account(email)).role, role)
      await expectAllRoutesRefused(await signIn(email), 403, "FORBIDDEN")
    })
  }

  it("refuse une session absente ou inconnue", async () => {
    await expectAllRoutesRefused(undefined, 401, "UNAUTHENTICATED")
    const name = (await signIn()).split("=")[0]
    await expectAllRoutesRefused(
      name + "=" + "a".repeat(43),
      401,
      "UNAUTHENTICATED"
    )
  })

  it("refuse une session expirée, révoquée ou liée à un compte inactif", async () => {
    const admin = await fixture()
    const expired = await signIn(admin.email)
    await backend.prisma.accountSession.updateMany({
      where: { accountId: admin.id },
      data: {
        createdAt: new Date(Date.now() - 7_200_000),
        expiresAt: new Date(Date.now() - 3_600_000),
      },
    })
    await expectAllRoutesRefused(expired, 401, "UNAUTHENTICATED")
    const revoked = await signIn(admin.email)
    await backend.prisma.accountSession.deleteMany({
      where: { accountId: admin.id },
    })
    await expectAllRoutesRefused(revoked, 401, "UNAUTHENTICATED")
    const disabled = await signIn(admin.email)
    await backend.prisma.account.update({
      where: { id: admin.id },
      data: { isActive: false },
    })
    await expectAllRoutesRefused(disabled, 401, "UNAUTHENTICATED")
  })

  it("vérifie l'origine et le type de contenu sur les trois écritures", async () => {
    const cookie = await signIn()
    const target = await fixture()
    const before = await auditCount()
    for (const origin of [null, "https://exemple.test"]) {
      await expectError(
        await create(input(), cookie, origin),
        403,
        "ORIGIN_FORBIDDEN"
      )
      await expectError(
        await patch(target.id, { firstName: "Interdit" }, cookie, origin),
        403,
        "ORIGIN_FORBIDDEN"
      )
      await expectError(
        await status(target.id, { isActive: false }, cookie, origin),
        403,
        "ORIGIN_FORBIDDEN"
      )
    }
    const wrongType = {
      cookie,
      headers: { "content-type": "text/plain" },
      body: "{}",
    }
    await expectError(
      await backend.accounts.POST(
        request(ACCOUNTS, { ...wrongType, method: "POST" })
      ),
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    )
    await expectError(
      await backend.account.PATCH(
        request(`${ACCOUNTS}/${target.id}`, { ...wrongType, method: "PATCH" }),
        context(target.id)
      ),
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    )
    await expectError(
      await backend.status.PATCH(
        request(`${ACCOUNTS}/${target.id}/status`, {
          ...wrongType,
          method: "PATCH",
        }),
        context(target.id)
      ),
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    )
    await expectError(
      await create(input({ firstName: "x".repeat(16 * 1024) }), cookie),
      413,
      "PAYLOAD_TOO_LARGE"
    )
    await expectError(
      await backend.accounts.POST(
        request(ACCOUNTS, {
          method: "POST",
          cookie,
          headers: { "content-type": "application/json" },
          body: "{",
        })
      ),
      400,
      "MALFORMED_JSON"
    )
    assert.equal(await auditCount(), before)
  })

  it("revalide l'acteur après authentification et avant la création", async () => {
    const actor = await fixture()
    const cookie = await signIn(actor.email)
    const body = input()
    const count = await auditCount()
    let revoked = false
    const stream = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          const result = await backend.prisma.accountSession.deleteMany({
            where: { accountId: actor.id },
          })
          revoked = result.count === 1
          controller.enqueue(new TextEncoder().encode(JSON.stringify(body)))
          controller.close()
        },
      },
      { highWaterMark: 0 }
    )
    const options = {
      ...json("POST", body, cookie),
      body: stream,
      duplex: "half",
    } as const
    await expectError(
      await backend.accounts.POST(request(ACCOUNTS, options)),
      401,
      "UNAUTHENTICATED"
    )
    assert.ok(revoked)
    assert.equal(
      await backend.prisma.account.count({ where: { email: body.email } }),
      0
    )
    assert.equal(await auditCount(), count)
  })
})

describe("consultation des comptes", () => {
  it("respecte l'enveloppe, le tri stable et le total incluant les comptes inactifs", async () => {
    const cookie = await signIn()
    const tied = await Promise.all([
      fixture({ firstName: "Même", lastName: "Nom", isActive: false }),
      fixture({ firstName: "Même", lastName: "Nom" }),
    ])
    const ordered = await backend.prisma.account.findMany({
      select: { id: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    })
    const response = await list(cookie)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    const body = await response.json()
    assert.deepEqual(Object.keys(body), ["data", "page"])
    assert.deepEqual(body.page, { number: 1, size: 25, total: ordered.length })
    assert.deepEqual(
      body.data.map((item: AccountDto) => item.id),
      ordered.slice(0, 25).map(({ id }) => id)
    )
    for (const item of body.data) assertPublic(item)

    const paged = await list(cookie, "?page=2&pageSize=2")
    assert.equal(paged.status, 200)
    const second = await paged.json()
    assert.deepEqual(second.page, { number: 2, size: 2, total: ordered.length })
    assert.deepEqual(
      second.data.map((item: AccountDto) => item.id),
      ordered.slice(2, 4).map(({ id }) => id)
    )
    const maximum = await list(cookie, "?page=1&pageSize=100")
    assert.equal(maximum.status, 200)
    const all = (await maximum.json()).data as AccountDto[]
    assert.deepEqual(
      all
        .filter((item) => tied.some(({ id }) => id === item.id))
        .map(({ id }) => id),
      tied.map(({ id }) => id).sort()
    )
    assert.equal(all.find(({ id }) => id === tied[0].id)?.isActive, false)
    const emptyPage = await list(cookie, "?page=9007199254740991&pageSize=100")
    assert.equal(emptyPage.status, 200)
    assert.deepEqual(await emptyPage.json(), {
      data: [],
      page: {
        number: Number.MAX_SAFE_INTEGER,
        size: 100,
        total: ordered.length,
      },
    })
  })

  it("rejette la pagination invalide, les doublons et les paramètres inconnus", async () => {
    const cookie = await signIn()
    for (const query of [
      "?page=0",
      "?page=-1",
      "?page=1.5",
      "?page=1e2",
      "?page=",
      "?page=9007199254740992",
      "?pageSize=0",
      "?pageSize=101",
      "?pageSize=abc",
      "?page=1&page=2",
      "?role=ADMIN",
    ]) {
      await expectError(await list(cookie, query), 400, "VALIDATION_ERROR")
    }
    assert.equal((await list(cookie, "?pageSize=1")).status, 200)
  })

  it("lit un compte inactif et rejette les UUID invalides ou inconnus", async () => {
    const cookie = await signIn()
    const target = await fixture({ isActive: false })
    assert.equal(
      (await expectData(await get(target.id.toUpperCase(), cookie))).isActive,
      false
    )
    for (const id of ["sans-uuid", randomUUID()]) {
      const expected: [number, string] =
        id === "sans-uuid" ? [400, "VALIDATION_ERROR"] : [404, "NOT_FOUND"]
      await expectError(await get(id, cookie), ...expected)
      await expectError(
        await patch(id, { lastName: "Nom" }, cookie),
        ...expected
      )
      await expectError(
        await status(id, { isActive: false }, cookie),
        ...expected
      )
    }
  })
})

describe("création, modification et unicités", () => {
  it("crée un ADMIN sans membre, hache la valeur originale et permet la connexion", async () => {
    const cookie = await signIn()
    const body = input({
      firstName: "  Jeanne ",
      email: " ADMIN-QA@Example.Test ",
      password: "  " + "é".repeat(511),
    })
    const dto = await expectData(await create(body, cookie), 201)
    assert.equal(dto.firstName, "Jeanne")
    assert.equal(dto.email, "admin-qa@example.test")
    assert.equal(dto.role, "ADMIN")
    assert.equal(dto.member, null)
    assert.equal(dto.isActive, true)
    const row = await account(dto.email)
    assert.ok(row.passwordHash !== body.password)
    assert.ok(
      await backend.password.verifyPassword(
        String(body.password),
        row.passwordHash
      )
    )
    assert.equal((await login(dto.email, String(body.password))).status, 200)
    assert.equal(
      (await login(dto.email, String(body.password).trim())).status,
      401
    )

    const [event] = await events(dto.id)
    assert.equal(event.operation, "CREATE_ACCOUNT")
    assert.equal(event.actorAccountId, (await account(ADMIN)).id)
    assert.equal(event.entityId, dto.id)
    assert.ok(Math.abs(Date.now() - event.occurredAt.getTime()) < 60_000)
    assert.deepEqual(event.details, {
      fields: ["firstName", "lastName", "email", "role"],
      isActive: true,
    })
  })

  it("rattache un compte non admin sans lier adresse de connexion et mandat", async () => {
    const cookie = await signIn()
    const target = await member()
    const source = await account(MEMBER)
    const sourceMandate = await backend.prisma.mandate.findFirstOrThrow({
      where: { memberId: source.memberId! },
    })
    const mandate = await backend.prisma.mandate.create({
      data: {
        memberId: target.id,
        seatId: sourceMandate.seatId,
        function: "MEMBER",
        kind: "TITULAR",
        startDate: new Date("2099-01-01"),
        endDate: new Date("2099-12-31"),
      },
    })
    const dto = await expectData(
      await create(
        input({
          role: "PRESIDENT",
          memberId: target.id,
          email: source.email.replace("@", "+independant@"),
        }),
        cookie
      ),
      201
    )
    assert.deepEqual(dto.member, { id: target.id, fullName: target.fullName })
    assert.equal(dto.role, "PRESIDENT")
    assert.equal(dto.isActive, true)
    assert.equal(
      (
        await backend.prisma.member.findUniqueOrThrow({
          where: { id: target.id },
        })
      ).email,
      target.email
    )
    assert.equal(
      (
        await backend.prisma.mandate.findUniqueOrThrow({
          where: { id: mandate.id },
        })
      ).function,
      "MEMBER"
    )
    const crossEmail = await member()
    const independent = await expectData(
      await create(input({ email: crossEmail.email }), cookie),
      201
    )
    assert.equal(independent.email, crossEmail.email)
    assert.equal(independent.member, null)
  })

  it("rejette un membre obligatoire absent, inexistant ou déjà rattaché à un compte désactivé", async () => {
    const cookie = await signIn()
    const target = await member()
    const disabled = await fixture({
      memberId: target.id,
      role: "MEMBER",
      isActive: false,
    })
    const count = await auditCount()
    await expectError(
      await create(input({ role: "MEMBER" }), cookie),
      400,
      "VALIDATION_ERROR"
    )
    await expectError(
      await create(input({ role: "MEMBER", memberId: randomUUID() }), cookie),
      404,
      "NOT_FOUND"
    )
    await expectError(
      await create(input({ role: "MEMBER", memberId: target.id }), cookie),
      409,
      "ACCOUNT_MEMBER_CONFLICT"
    )
    await expectError(
      await create(
        input({ email: " " + disabled.email.toUpperCase() + " " }),
        cookie
      ),
      409,
      "ACCOUNT_EMAIL_CONFLICT"
    )
    assert.equal(await auditCount(), count)
  })

  it("valide strictement les champs d'identité et la politique de mot de passe", async () => {
    const cookie = await signIn()
    const count = await auditCount()
    for (const overrides of [
      { firstName: " " },
      { lastName: 12 },
      { email: "mauvais" },
      { role: "admin" },
      { memberId: "123" },
      { password: "   court   " },
      { password: "é".repeat(513) },
      { id: randomUUID() },
      { passwordHash: "confidentiel" },
      { isActive: false },
      { sessions: [] },
    ]) {
      const result = await expectError(
        await create(input(overrides), cookie),
        400,
        "VALIDATION_ERROR"
      )
      assert.ok(!JSON.stringify(result).includes("confidentiel"))
    }
    assert.equal(await auditCount(), count)
  })

  it("modifie partiellement, conserve le profil et valide le compte résultant", async () => {
    const cookie = await signIn()
    const target = await fixture()
    const profile = await backend.prisma.accountProfile.create({
      data: { accountId: target.id, bio: "Biographie personnelle" },
    })
    const dto = await expectData(
      await patch(target.id, { firstName: " Alice " }, cookie)
    )
    assert.equal(dto.firstName, "Alice")
    assert.equal(dto.lastName, target.lastName)
    assert.equal(dto.email, target.email)
    assert.equal(dto.member, null)
    await expectError(
      await patch(target.id, { role: "MEMBER" }, cookie),
      400,
      "VALIDATION_ERROR"
    )
    const link = await member()
    const linked = await expectData(
      await patch(target.id, { role: "MEMBER", memberId: link.id }, cookie)
    )
    assert.equal(linked.role, "MEMBER")
    assert.equal(linked.member?.id, link.id)
    await expectError(
      await patch(target.id, { memberId: null }, cookie),
      400,
      "VALIDATION_ERROR"
    )
    await expectError(
      await patch(target.id, { memberId: randomUUID() }, cookie),
      404,
      "NOT_FOUND"
    )
    const occupied = (await account(MEMBER)).memberId
    await expectError(
      await patch(target.id, { memberId: occupied }, cookie),
      409,
      "ACCOUNT_MEMBER_CONFLICT"
    )
    await expectError(
      await patch(target.id, { email: ADMIN.toUpperCase() }, cookie),
      409,
      "ACCOUNT_EMAIL_CONFLICT"
    )
    assert.deepEqual(
      await backend.prisma.accountProfile.findUnique({
        where: { accountId: target.id },
      }),
      profile
    )
    const changes = await events(target.id)
    assert.equal(changes.length, 2)
    for (const event of changes) {
      assert.equal(event.operation, "UPDATE_ACCOUNT")
      assert.equal(event.actorAccountId, (await account(ADMIN)).id)
    }
    assert.deepEqual(
      changes.map((event) => JSON.stringify(event.details)).sort(),
      [
        JSON.stringify({ fields: ["firstName"] }),
        JSON.stringify({ fields: ["role", "memberId"] }),
      ].sort()
    )
  })

  it("rejette le PATCH vide, les champs interdits et un statut invalide", async () => {
    const cookie = await signIn()
    const target = await fixture()
    for (const body of [
      {},
      { password: "secret-interdit" },
      { passwordHash: "secret-interdit" },
      { accountId: target.id },
      { id: target.id },
      { role: null },
      { isActive: false },
      { sessions: [] },
    ]) {
      const error = await expectError(
        await patch(target.id, body, cookie),
        400,
        "VALIDATION_ERROR"
      )
      assert.ok(!JSON.stringify(error).includes("secret-interdit"))
    }
    for (const body of [
      {},
      { isActive: "false" },
      { isActive: true, role: "ADMIN" },
    ]) {
      await expectError(
        await status(target.id, body, cookie),
        400,
        "VALIDATION_ERROR"
      )
    }
    assert.deepEqual(await events(target.id), [])
  })

  it("sérialise les créations concurrentes sur le même e-mail normalisé", async () => {
    const cookie = await signIn()
    const value = input()
    const results = await Promise.all([
      create(value, cookie),
      create(
        { ...value, email: " " + value.email.toUpperCase() + " " },
        cookie
      ),
    ])
    const [success, error] = results.sort((a, b) => a.status - b.status)
    const dto = await expectData(success, 201)
    await expectError(error, 409, "ACCOUNT_EMAIL_CONFLICT")
    assert.equal((await events(dto.id)).length, 1)
  })

  it("sérialise les modifications concurrentes visant le même rattachement", async () => {
    const cookie = await signIn()
    const [a, b, target] = await Promise.all([fixture(), fixture(), member()])
    const results = await Promise.all([
      patch(a.id, { memberId: target.id }, cookie),
      patch(b.id, { memberId: target.id }, cookie),
    ])
    const [success, error] = results.sort(
      (left, right) => left.status - right.status
    )
    assert.equal((await expectData(success)).member?.id, target.id)
    await expectError(error, 409, "ACCOUNT_MEMBER_CONFLICT")
    assert.equal(
      await backend.prisma.account.count({ where: { memberId: target.id } }),
      1
    )
    assert.equal((await events(a.id)).length + (await events(b.id)).length, 1)
  })
})

describe("sessions, statuts et atomicité de l'audit", () => {
  it("traduit les violations PostgreSQL d'unicité après les vérifications métier", async () => {
    const cookie = await signIn()
    const link = await member()
    const count = await auditCount()
    await withConnection(run, async (db) => {
      // La ligne concurrente est simulée après les contrôles, dans le même INSERT.
      await db.query(`
        CREATE FUNCTION test_collision_account() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          INSERT INTO accounts (id, first_name, last_name, email, password_hash, role, member_id)
          VALUES (
            gen_random_uuid(), 'Fixture', 'Collision',
            CASE WHEN NEW.first_name = 'Collision e-mail' THEN NEW.email
                 ELSE 'collision-' || gen_random_uuid() || '@example.test' END,
            NEW.password_hash, 'ADMIN',
            CASE WHEN NEW.first_name = 'Collision membre' THEN NEW.member_id END
          );
          RETURN NEW;
        END; $$;
        CREATE TRIGGER test_collision_account BEFORE INSERT ON accounts
        FOR EACH ROW WHEN (NEW.first_name IN ('Collision e-mail', 'Collision membre'))
        EXECUTE FUNCTION test_collision_account();
      `)
      try {
        const byEmail = input({ firstName: "Collision e-mail" })
        await expectError(
          await create(byEmail, cookie),
          409,
          "ACCOUNT_EMAIL_CONFLICT"
        )
        assert.equal(
          await backend.prisma.account.count({
            where: { email: byEmail.email },
          }),
          0
        )
        const byMember = input({
          firstName: "Collision membre",
          memberId: link.id,
        })
        await expectError(
          await create(byMember, cookie),
          409,
          "ACCOUNT_MEMBER_CONFLICT"
        )
        assert.equal(
          await backend.prisma.account.count({ where: { memberId: link.id } }),
          0
        )
      } finally {
        await db.query(
          "DROP TRIGGER test_collision_account ON accounts; DROP FUNCTION test_collision_account()"
        )
      }
    })
    assert.equal(await auditCount(), count)
  })

  for (const field of ["role", "email", "memberId"] as const) {
    it(`révoque toutes les sessions lors d'un changement effectif de ${field}`, async () => {
      const admin = await signIn()
      const target = await fixture()
      const first = await signIn(target.email)
      const second = await signIn(target.email)
      const link = await member()
      const changes = {
        role: { role: "MEMBER", memberId: link.id },
        email: { email: link.email },
        memberId: { memberId: link.id },
      }
      await expectData(await patch(target.id, changes[field], admin))
      assert.equal(await sessionCount(target.id), 0)
      await expectError(await me(first), 401, "UNAUTHENTICATED")
      await expectError(await me(second), 401, "UNAUTHENTICATED")
      assert.equal((await me(admin)).status, 200)
    })
  }

  it("préserve les sessions lors d'un changement de nom ou d'un PATCH sans effet", async () => {
    const admin = await signIn()
    const target = await fixture()
    const cookie = await signIn(target.email)
    await expectData(
      await patch(target.id, { firstName: "Anne", lastName: "Nouveau" }, admin)
    )
    const lastWrite = await account(target.email)
    await expectData(
      await patch(
        target.id,
        {
          firstName: " Anne ",
          email: target.email.toUpperCase(),
          memberId: null,
        },
        admin
      )
    )
    assert.equal((await me(cookie)).status, 200)
    assert.equal(await sessionCount(target.id), 1)
    assert.deepEqual(
      (await account(target.email)).updatedAt,
      lastWrite.updatedAt
    )
    const changes = await events(target.id)
    assert.equal(changes.length, 1)
    assert.deepEqual(changes[0].details, { fields: ["firstName", "lastName"] })
  })

  it("désactive et réactive sans perdre le profil ni rétablir les anciennes sessions", async () => {
    const admin = await signIn()
    const link = await member()
    const target = await fixture({ memberId: link.id })
    const profile = await backend.prisma.accountProfile.create({
      data: { accountId: target.id, bio: "Profil" },
    })
    const first = await signIn(target.email)
    const second = await signIn(target.email)
    for (const isActive of [false, false, true, true]) {
      const dto = await expectData(await status(target.id, { isActive }, admin))
      assert.equal(dto.isActive, isActive)
      assert.equal(dto.member?.id, link.id)
      assert.equal(await sessionCount(target.id), 0)
      if (!isActive)
        await expectError(await login(target.email), 401, "INVALID_CREDENTIALS")
    }
    for (const cookie of [first, second])
      await expectError(await me(cookie), 401, "UNAUTHENTICATED")
    assert.ok(await signIn(target.email))
    assert.deepEqual(
      await backend.prisma.accountProfile.findUnique({
        where: { accountId: target.id },
      }),
      profile
    )
    const changes = await events(target.id)
    assert.equal(changes.length, 2)
    const actor = (await account(ADMIN)).id
    for (const event of changes) assert.equal(event.actorAccountId, actor)
    assert.deepEqual(
      changes.find(({ operation }) => operation === "DEACTIVATE_ACCOUNT")
        ?.details,
      { fields: ["isActive"], isActive: false }
    )
    assert.deepEqual(
      changes.find(({ operation }) => operation === "REACTIVATE_ACCOUNT")
        ?.details,
      { fields: ["isActive"], isActive: true }
    )
  })

  it("annule la mutation et la révocation lorsque l'insertion d'audit échoue", async () => {
    const admin = await signIn()
    const target = await fixture()
    const token = await signIn(target.email)
    await withConnection(run, async (db) => {
      await db.query(`
        CREATE FUNCTION test_reject_account_audit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Échec d’audit simulé'; END; $$;
        CREATE TRIGGER test_reject_account_audit BEFORE INSERT ON audit_events
        FOR EACH ROW WHEN (NEW.operation = 'DEACTIVATE_ACCOUNT')
        EXECUTE FUNCTION test_reject_account_audit();
      `)
      try {
        await expectError(
          await status(target.id, { isActive: false }, admin),
          500,
          "INTERNAL_ERROR"
        )
        assert.equal((await account(target.email)).isActive, true)
        assert.equal(await sessionCount(target.id), 1)
        assert.equal((await me(token)).status, 200)
        assert.deepEqual(await events(target.id), [])
      } finally {
        await db.query(
          "DROP TRIGGER test_reject_account_audit ON audit_events; DROP FUNCTION test_reject_account_audit()"
        )
      }
    })
  })

  it("refuse une connexion à l'ancienne adresse déjà en attente du verrou", async () => {
    const target = await fixture()
    const newEmail = (await member()).email
    await withConnection(run, async (db) => {
      await db.query("BEGIN")
      await db.query("SELECT pg_advisory_xact_lock($1::bigint)", [
        backend.tx.COMMITTEE_WRITE_LOCK_KEY.toString(),
      ])
      const signIn = login(target.email)
      try {
        const deadline = Date.now() + 5_000
        for (;;) {
          const { rows } = await db.query<{ waiting: boolean }>(
            "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND database = (SELECT oid FROM pg_database WHERE datname = current_database()) AND objid = $1::oid AND NOT granted) AS waiting",
            [backend.tx.COMMITTEE_WRITE_LOCK_KEY.toString()]
          )
          if (rows[0].waiting) break
          assert.ok(
            Date.now() < deadline,
            "La connexion doit atteindre le verrou transactionnel."
          )
          await delay(25)
        }
        await db.query("UPDATE accounts SET email = $1 WHERE id = $2", [
          newEmail,
          target.id,
        ])
        await db.query("COMMIT")
      } finally {
        await db.query("ROLLBACK")
        await expectError(await signIn, 401, "INVALID_CREDENTIALS")
      }
    })
    assert.equal(await sessionCount(target.id), 0)
    assert.equal((await login(newEmail)).status, 200)
  })
})

describe("protection transactionnelle du dernier administrateur", () => {
  const activeAdmins = () =>
    backend.prisma.account.findMany({
      where: { role: "ADMIN", isActive: true },
      select: { id: true },
    })

  async function withActiveAdmins(ids: string[], test: () => Promise<void>) {
    const others = (await activeAdmins())
      .map(({ id }) => id)
      .filter((id) => !ids.includes(id))
    await backend.prisma.account.updateMany({
      where: { id: { in: others } },
      data: { isActive: false },
    })
    try {
      await test()
    } finally {
      await backend.prisma.account.updateMany({
        where: { id: { in: [...ids, ...others] } },
        data: { role: "ADMIN", isActive: true },
      })
    }
  }

  it("refuse la désactivation et la rétrogradation du dernier administrateur actif", async () => {
    const actor = await account(ADMIN)
    const link = await member()
    const cookie = await signIn()
    await withActiveAdmins([actor.id], async () => {
      const count = (await events(actor.id)).length
      await expectError(
        await status(actor.id, { isActive: false }, cookie),
        409,
        "LAST_ACTIVE_ADMIN"
      )
      await expectError(
        await patch(actor.id, { role: "MEMBER", memberId: link.id }, cookie),
        409,
        "LAST_ACTIVE_ADMIN"
      )
      assert.equal((await events(actor.id)).length, count)
      assert.equal((await me(cookie)).status, 200)
      assert.equal((await activeAdmins()).length, 1)
    })
  })

  for (const [first, second] of [
    ["status", "status"],
    ["role", "role"],
    ["status", "role"],
  ] as const) {
    it(`conserve un administrateur après deux opérations concurrentes ${first}/${second}`, async () => {
      const a = await fixture({ memberId: (await member()).id })
      const b = await fixture({ memberId: (await member()).id })
      const aCookie = await signIn(a.email)
      const bCookie = await signIn(b.email)
      const remove = (kind: "status" | "role", id: string, cookie: string) =>
        kind === "status"
          ? status(id, { isActive: false }, cookie)
          : patch(id, { role: "MEMBER" }, cookie)
      await withActiveAdmins([a.id, b.id], async () => {
        const responses = await Promise.all([
          remove(first, a.id, aCookie),
          remove(second, b.id, bCookie),
        ])
        const [success, error] = responses.sort(
          (left, right) => left.status - right.status
        )
        const changed = await expectData(success)
        await expectError(error, 409, "LAST_ACTIVE_ADMIN")
        const remaining = await activeAdmins()
        assert.equal(remaining.length, 1)
        assert.notEqual(remaining[0].id, changed.id)
        await expectError(
          await me(changed.id === a.id ? aCookie : bCookie),
          401,
          "UNAUTHENTICATED"
        )
        assert.equal(
          (await me(remaining[0].id === a.id ? aCookie : bCookie)).status,
          200
        )
        assert.equal(
          (await events(a.id)).length + (await events(b.id)).length,
          1
        )
      })
    })
  }
})
