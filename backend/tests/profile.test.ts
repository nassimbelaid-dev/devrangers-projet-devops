import assert from "node:assert/strict"
import { after, before, beforeEach, describe, it } from "node:test"

import type { ProfileDto } from "@backend/modules/profile/profile.dto"
import type { TestRun } from "../../tests/database/environment"

import { provision, runPnpm } from "../../tests/database/environment"

const ORIGIN = "http://localhost:3000"
const PROFILE_PATH = "/api/v1/me/profile"
const ADMIN = "admin@comite.test"
const MEMBER = "membre@comite.test"
const emptyProfile: ProfileDto = {
  phone: null,
  position: null,
  department: null,
  bio: null,
}
const fullProfile: ProfileDto = {
  phone: "+213 555 00 00 00",
  position: "Enseignant",
  department: "Informatique",
  bio: "Membre du comité scientifique.",
}

let run: TestRun
let backend: Awaited<ReturnType<typeof loadBackend>>

async function loadBackend() {
  const [profile, signIn, signOut, me, rateLimit, env, { prisma }] =
    await Promise.all([
      import("@/app/api/v1/me/profile/route"),
      import("@/app/api/v1/auth/sign-in/route"),
      import("@/app/api/v1/auth/sign-out/route"),
      import("@/app/api/v1/me/route"),
      import("@backend/modules/auth/rate-limit"),
      import("@backend/config/env"),
      import("@/lib/prisma"),
    ])
  env.resetEnvCache()
  return { profile, signIn, signOut, me, rateLimit, prisma }
}

type RequestOptions = RequestInit & { cookie?: string; origin?: string | null }

function request(path: string, options: RequestOptions = {}) {
  const { cookie, origin, ...init } = options
  const headers = new Headers(init.headers)
  if (init.method && init.method !== "GET" && origin !== null) {
    headers.set("origin", origin ?? ORIGIN)
  }
  if (cookie) headers.set("cookie", cookie)
  return new Request(ORIGIN + path, { ...init, headers })
}

function signInRequest(email: string) {
  return request("/api/v1/auth/sign-in", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: run.password }),
  })
}

async function signIn(email = ADMIN) {
  const response = await backend.signIn.POST(signInRequest(email))
  assert.equal(response.status, 200)
  const cookie = response.headers.getSetCookie()[0]?.split(";")[0]
  assert.ok(cookie)
  return cookie
}

function readProfile(cookie?: string) {
  return backend.profile.GET(request(PROFILE_PATH, { cookie }))
}

function patchProfile(
  cookie: string | undefined,
  body: unknown,
  origin?: string | null
) {
  return backend.profile.PATCH(
    request(PROFILE_PATH, {
      method: "PATCH",
      cookie,
      origin,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  )
}

async function expectProfile(response: Response, profile: ProfileDto) {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  assert.equal(response.headers.has("set-cookie"), false)
  assert.deepEqual(await response.json(), { data: profile })
}

async function expectError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  const body = await response.json()
  assert.deepEqual(Object.keys(body), ["error"])
  const { error } = body
  assert.equal(error.code, code)
  assert.equal(typeof error.message, "string")
  assert.match(error.requestId, /^[a-f0-9-]{36}$/)
  assert.equal(error.requestId, response.headers.get("x-request-id"))
  assert.ok(
    Object.keys(error).every((key) =>
      ["code", "message", "requestId", "details"].includes(key)
    )
  )
  for (const detail of error.details ?? []) {
    assert.deepEqual(Object.keys(detail), ["path", "issue"])
  }
  return body
}

function account(email = ADMIN) {
  return backend.prisma.account.findUniqueOrThrow({ where: { email } })
}

async function expectNoProfiles() {
  assert.equal(await backend.prisma.accountProfile.count(), 0)
}

before(async () => {
  run = await provision()
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed")

  assert.match(run.url.pathname, /^\/comite_scientifique_test_[0-9a-f]{16}$/)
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
  await backend.prisma.accountProfile.deleteMany()
})

after(async () => {
  await backend?.prisma.$disconnect()
})

describe("lecture et persistance du profil", () => {
  it("renvoie quatre champs à null sans créer de ligne", async () => {
    await expectProfile(await readProfile(await signIn()), emptyProfile)
    await expectNoProfiles()
  })

  it("crée le profil au premier PATCH et le relit depuis une autre session", async () => {
    const cookie = await signIn()
    const expected = { ...emptyProfile, phone: fullProfile.phone }
    await expectProfile(
      await patchProfile(cookie, { phone: fullProfile.phone }),
      expected
    )
    const { id: accountId } = await account()
    assert.equal(
      await backend.prisma.accountProfile.count({ where: { accountId } }),
      1
    )

    const secondCookie = await signIn()
    assert.ok(secondCookie !== cookie, "Une seconde session a été créée.")
    await expectProfile(await readProfile(secondCookie), expected)
  })

  it("modifie les quatre champs, puis conserve les champs omis et efface un champ à null", async () => {
    const cookie = await signIn()
    await expectProfile(await patchProfile(cookie, fullProfile), fullProfile)
    const expected = { ...fullProfile, department: "Mathématiques" }
    await expectProfile(
      await patchProfile(cookie, { department: expected.department }),
      expected
    )
    await expectProfile(await patchProfile(cookie, { bio: null }), {
      ...expected,
      bio: null,
    })
  })

  it("préserve les chaînes vides et les espaces tels quels", async () => {
    const cookie = await signIn()
    const values = { phone: "", position: "  ", bio: "  Texte 📝  " }
    await expectProfile(await patchProfile(cookie, values), {
      ...emptyProfile,
      ...values,
    })
    await expectProfile(await readProfile(cookie), {
      ...emptyProfile,
      ...values,
    })
  })

  it("réinitialise les quatre champs en conservant la ligne et les surcharges historiques", async () => {
    const { id: accountId } = await account()
    const historical = {
      firstName: "Ancien prénom",
      lastName: "Ancien nom",
      contactEmail: "historique@example.test",
    }
    const { id } = await backend.prisma.accountProfile.create({
      data: { accountId, ...historical },
    })
    const cookie = await signIn()
    await expectProfile(await patchProfile(cookie, fullProfile), fullProfile)
    await expectProfile(await patchProfile(cookie, emptyProfile), emptyProfile)
    await expectProfile(await readProfile(cookie), emptyProfile)
    assert.deepEqual(
      await backend.prisma.accountProfile.findUnique({ where: { accountId } }),
      { id, accountId, ...historical, ...emptyProfile }
    )
  })

  it("préserve le compte et le contrat public GET /me", async () => {
    const cookie = await signIn(MEMBER)
    const { passwordHash, ...before } = await account(MEMBER)
    const me = () => backend.me.GET(request("/api/v1/me", { cookie }))
    const identity = await me()
    assert.equal(identity.status, 200)
    const beforeIdentity = await identity.json()
    const { data } = beforeIdentity
    assert.deepEqual(Object.keys(data).sort(), [
      "capabilities",
      "email",
      "firstName",
      "id",
      "lastName",
      "member",
      "role",
    ])
    assert.equal(data.role, "MEMBER")
    assert.equal(data.email, MEMBER)
    assert.ok(data.capabilities.includes("profile.self"))

    await expectProfile(await patchProfile(cookie, fullProfile), fullProfile)
    const { passwordHash: afterHash, ...after } = await account(MEMBER)
    assert.ok(
      afterHash === passwordHash,
      "L'empreinte du mot de passe est conservée."
    )
    assert.deepEqual(after, before)
    const currentIdentity = await me()
    assert.equal(currentIdentity.status, 200)
    assert.deepEqual(await currentIdentity.json(), beforeIdentity)
  })
})

describe("validation HTTP et DTO strict", () => {
  it("rejette le corps absent, l'objet vide, les types incorrects et le JSON mal formé", async () => {
    const cookie = await signIn()
    const raw = (body?: string) =>
      backend.profile.PATCH(
        request(PROFILE_PATH, {
          method: "PATCH",
          cookie,
          headers: { "content-type": "application/json" },
          body,
        })
      )
    await expectError(await raw(), 400, "VALIDATION_ERROR")
    await expectError(await raw(""), 400, "MALFORMED_JSON")
    await expectError(await raw('{"phone":'), 400, "MALFORMED_JSON")
    for (const body of [
      {},
      [],
      null,
      "texte",
      { phone: 42 },
      { position: true },
      { department: [] },
      { bio: {} },
      { bio: "NUL\0" },
      { bio: "\ud800" },
    ]) {
      await expectError(
        await patchProfile(cookie, body),
        400,
        "VALIDATION_ERROR"
      )
    }
    await expectNoProfiles()
  })

  it("rejette les champs inconnus et les champs d'identité, de rôle et de sécurité", async () => {
    const cookie = await signIn()
    for (const key of [
      "extra",
      "id",
      "accountId",
      "firstName",
      "lastName",
      "email",
      "contactEmail",
      "role",
      "memberId",
      "isActive",
      "password",
      "passwordHash",
      "__proto__",
    ]) {
      const response = await patchProfile(cookie, {
        phone: "01",
        [key]: "valeur-rejetée",
      })
      const body = await expectError(response, 400, "VALIDATION_ERROR")
      assert.ok(!JSON.stringify(body).includes("valeur-rejetée"))
    }
    await expectNoProfiles()
  })

  const limits = {
    phone: 30,
    position: 100,
    department: 150,
    bio: 500,
  } as const
  for (const field of Object.keys(limits) as Array<keyof typeof limits>) {
    it(`accepte la limite de ${field} et rejette son dépassement sans modifier le profil`, async () => {
      const cookie = await signIn()
      const value = "é".repeat(limits[field])
      const expected = { ...emptyProfile, [field]: value }
      await expectProfile(
        await patchProfile(cookie, { [field]: value }),
        expected
      )
      await expectError(
        await patchProfile(cookie, { [field]: value + "é" }),
        400,
        "VALIDATION_ERROR"
      )
      await expectProfile(await readProfile(cookie), expected)
    })
  }

  it("exige application/json et applique la limite de 16 Kio", async () => {
    const cookie = await signIn()
    const raw = (body: Uint8Array<ArrayBuffer>, headers?: HeadersInit) =>
      backend.profile.PATCH(
        request(PROFILE_PATH, { method: "PATCH", cookie, body, headers })
      )
    const json = new TextEncoder().encode('{"bio":"Texte"}')
    await expectError(await raw(json), 415, "UNSUPPORTED_MEDIA_TYPE")
    await expectError(
      await raw(json, { "content-type": "text/plain" }),
      415,
      "UNSUPPORTED_MEDIA_TYPE"
    )
    await expectError(
      await raw(new Uint8Array(16 * 1024 + 1), {
        "content-type": "application/json",
      }),
      413,
      "PAYLOAD_TOO_LARGE"
    )
    await expectNoProfiles()
    await expectProfile(
      await raw(json, { "content-type": "application/json; charset=utf-8" }),
      { ...emptyProfile, bio: "Texte" }
    )
  })
})

describe("session, autorisation et confidentialité", () => {
  for (const [role, email] of [
    ["ADMIN", ADMIN],
    ["PRESIDENT", "president@comite.test"],
    ["SECRETARY", "secretaire@comite.test"],
    ["ARCHIVIST", "archives@comite.test"],
    ["MEMBER", MEMBER],
  ]) {
    it(`autorise ${role} à lire et modifier son profil`, async () => {
      assert.equal((await account(email)).role, role)
      const cookie = await signIn(email)
      await expectProfile(await readProfile(cookie), emptyProfile)
      await expectProfile(await patchProfile(cookie, { bio: role }), {
        ...emptyProfile,
        bio: role,
      })
    })
  }

  async function expectSessionRefusal(cookie?: string) {
    await expectError(await readProfile(cookie), 401, "UNAUTHENTICATED")
    await expectError(
      await patchProfile(cookie, fullProfile),
      401,
      "UNAUTHENTICATED"
    )
    await expectNoProfiles()
  }

  it("refuse les deux méthodes sans session", async () => {
    await expectSessionRefusal()
  })

  it("refuse les deux méthodes avec un jeton inconnu", async () => {
    const [name] = (await signIn()).split("=")
    await expectSessionRefusal(name + "=" + "a".repeat(43))
  })

  it("refuse les deux méthodes avec une session expirée", async () => {
    const cookie = await signIn()
    await backend.prisma.accountSession.updateMany({
      data: {
        createdAt: new Date(Date.now() - 7_200_000),
        expiresAt: new Date(Date.now() - 3_600_000),
      },
    })
    await expectSessionRefusal(cookie)
  })

  it("refuse les deux méthodes après révocation via sign-out", async () => {
    const cookie = await signIn()
    const response = await backend.signOut.POST(
      request("/api/v1/auth/sign-out", { method: "POST", cookie })
    )
    assert.equal(response.status, 204)
    await expectSessionRefusal(cookie)
  })

  it("refuse les deux méthodes à un compte désactivé après connexion", async () => {
    const cookie = await signIn(MEMBER)
    const { id } = await account(MEMBER)
    await backend.prisma.account.update({
      where: { id },
      data: { isActive: false },
    })
    try {
      await expectSessionRefusal(cookie)
    } finally {
      await backend.prisma.account.update({
        where: { id },
        data: { isActive: true },
      })
    }
  })

  it("refuse le PATCH quand Origin diffère ou manque", async () => {
    const cookie = await signIn()
    for (const origin of ["https://exemple.test", null]) {
      await expectError(
        await patchProfile(cookie, fullProfile, origin),
        403,
        "ORIGIN_FORBIDDEN"
      )
    }
    await expectNoProfiles()
  })

  it("isole les profils et refuse le ciblage d'un tiers par un ADMIN", async () => {
    const admin = await signIn()
    const member = await signIn(MEMBER)
    const target = await account(MEMBER)
    const adminProfile = { ...emptyProfile, bio: "Profil admin" }
    await expectProfile(await patchProfile(member, fullProfile), fullProfile)
    await expectProfile(await readProfile(admin), emptyProfile)
    await expectProfile(
      await backend.profile.PATCH(
        request(PROFILE_PATH + "?accountId=" + target.id, {
          method: "PATCH",
          cookie: admin,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ bio: adminProfile.bio }),
        })
      ),
      adminProfile
    )
    for (const key of ["id", "accountId", "memberId"]) {
      await expectError(
        await patchProfile(admin, {
          [key]: target.id,
          bio: "Écriture interdite",
        }),
        400,
        "VALIDATION_ERROR"
      )
    }
    await expectProfile(await readProfile(admin), adminProfile)
    await expectProfile(await readProfile(member), fullProfile)
  })

  it("revalide la session après l'authentification initiale et avant l'upsert", async () => {
    const cookie = await signIn()
    let revoked = false
    // Sans prélecture, pull est déclenché par le handler après requireActor.
    const body = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          const result = await backend.prisma.accountSession.deleteMany()
          revoked = result.count === 1
          controller.enqueue(
            new TextEncoder().encode(JSON.stringify(fullProfile))
          )
          controller.close()
        },
      },
      { highWaterMark: 0 }
    )
    const options = {
      method: "PATCH",
      cookie,
      headers: { "content-type": "application/json" },
      body,
      duplex: "half",
    } as const
    const response = await backend.profile.PATCH(request(PROFILE_PATH, options))
    assert.ok(revoked, "Le corps a été lu et la session révoquée.")
    await expectError(response, 401, "UNAUTHENTICATED")
    await expectNoProfiles()
  })
})

describe("concurrence PostgreSQL", () => {
  it("fusionne deux premières écritures disjointes en une seule ligne", async () => {
    const cookie = await signIn()
    await expectNoProfiles()
    const [phoneWrite, bioWrite] = await Promise.all([
      patchProfile(cookie, { phone: fullProfile.phone }),
      patchProfile(cookie, { bio: fullProfile.bio }),
    ])
    assert.equal(phoneWrite.status, 200)
    assert.equal(bioWrite.status, 200)
    const { id: accountId } = await account()
    assert.equal(
      await backend.prisma.accountProfile.count({ where: { accountId } }),
      1
    )
    await expectProfile(await readProfile(cookie), {
      ...emptyProfile,
      phone: fullProfile.phone,
      bio: fullProfile.bio,
    })
  })
})
