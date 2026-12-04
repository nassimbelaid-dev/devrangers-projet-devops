import assert from "node:assert/strict"
import test from "node:test"

import { getSessionUser, signIn, signOut } from "../src/lib/api/auth"
import { ApiError } from "../src/lib/api/client"
import { hasPermission } from "../src/lib/auth/permissions"
import { signInDestination } from "../src/lib/auth/redirect"
import { toAuthUser } from "../src/lib/auth/session"

test("le client utilise la même origine et respecte les réponses et erreurs HTTP", async (t) => {
  const identity = { id: "example", role: "MEMBER", capabilities: [] }
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        JSON.stringify({
          data: { user: identity, expiresAt: "2026-12-04T00:00:00Z" },
        })
      )
  )
  const input = { email: "someone@example.test", password: "test-input" }
  assert.deepEqual((await signIn(input)).user, identity)
  const [url, options] = fetch.mock.calls[0].arguments as unknown as [
    string,
    RequestInit,
  ]
  assert.equal(url, "/api/v1/auth/sign-in")
  assert.equal(options.method, "POST")
  assert.equal(options.credentials, "same-origin")
  assert.equal(options.cache, "no-store")
  assert.deepEqual(JSON.parse(String(options.body)), input)

  fetch.mock.mockImplementationOnce(
    async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "UNAUTHENTICATED",
            message: "Session requise",
            requestId: "qa",
          },
        }),
        { status: 401 }
      )
  )
  await assert.rejects(
    getSessionUser,
    (error) =>
      error instanceof ApiError &&
      error.status === 401 &&
      error.info.requestId === "qa"
  )
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 204 })
  )
  assert.equal(await signOut(), undefined)
  fetch.mock.mockImplementationOnce(async () => {
    throw new TypeError("offline")
  })
  await assert.rejects(
    getSessionUser,
    (error) => error instanceof ApiError && error.code === "NETWORK_ERROR"
  )
})

test("la reprise accepte uniquement une URL interne localisée", () => {
  assert.equal(
    signInDestination("fr", "/fr/meetings?meeting=r2"),
    "/fr/meetings?meeting=r2"
  )
  for (const next of [
    "//example.org",
    "/fr/\\example.org",
    "/fr/../en/audit",
    "/fr/sign-in",
    "https://example.org",
  ]) {
    assert.equal(signInDestination("fr", next), "/fr/dashboards/analytics")
  }
})

test("les capacités reçues contrôlent les droits sans inférer une identité métier", () => {
  const user = toAuthUser({
    id: "real-id",
    email: "someone@example.test",
    firstName: "Sam",
    lastName: "Test",
    role: "ADMIN",
    member: { id: "unknown-member", fullName: "Sam Test" },
    capabilities: ["audit.read"],
  })
  assert.equal(user.id, "real-id")
  assert.equal(user.memberId, undefined)
  assert.equal(hasPermission(user, "audit"), true)
  assert.equal(hasPermission(user, "users"), false)
  assert.equal(hasPermission(user, "members", "edit"), false)
})
