import assert from "node:assert/strict"
import test from "node:test"

import {
  createAccount,
  getAccount,
  listAccounts,
  setAccountStatus,
  updateAccount,
} from "../src/lib/api/accounts"
import { ApiError } from "../src/lib/api/client"
import { getProfile, updateProfile } from "../src/lib/api/profile"

test("comptes : le client lit la pagination au niveau de l’enveloppe et garde les autres contrats", async (t) => {
  const data = {
    id: "id-1",
    firstName: "Anne",
    lastName: "Martin",
    email: "anne@example.test",
    role: "ADMIN",
    isActive: true,
    member: null,
  }
  const page = { number: 2, size: 10, total: 21 }
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data })
  )
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({ data: [data], page })
  )
  assert.deepEqual(await listAccounts({ page: 2, pageSize: 10 }), {
    data: [data],
    page,
  })
  assert.deepEqual(await getAccount(data.id), data)
  const input = {
    firstName: "Anne",
    lastName: "Martin",
    email: "anne@example.test",
    role: "ADMIN",
    memberId: null,
    password: " value-for-test ",
  } as const
  await createAccount(input)
  await updateAccount(data.id, { memberId: null })
  await setAccountStatus(data.id, false)

  const calls = fetch.mock.calls.map(
    (call) => call.arguments as unknown as [string, RequestInit]
  )
  assert.deepEqual(
    calls.map(([url, options]) => [
      url,
      options.method ?? "GET",
      options.body ? JSON.parse(String(options.body)) : undefined,
    ]),
    [
      ["/api/v1/accounts?page=2&pageSize=10", "GET", undefined],
      ["/api/v1/accounts/id-1", "GET", undefined],
      ["/api/v1/accounts", "POST", input],
      ["/api/v1/accounts/id-1", "PATCH", { memberId: null }],
      ["/api/v1/accounts/id-1/status", "PATCH", { isActive: false }],
    ]
  )
  assert.ok(
    calls.every(
      ([, options]) =>
        options.credentials === "same-origin" && options.cache === "no-store"
    )
  )

  await assert.rejects(
    listAccounts(),
    (error) => error instanceof ApiError && error.code === "INVALID_RESPONSE"
  )
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({ data: [], page: { number: 1, size: 0, total: 0 } })
  )
  await assert.rejects(
    listAccounts(),
    (error) => error instanceof ApiError && error.code === "INVALID_RESPONSE"
  )
  fetch.mock.mockImplementationOnce(async () =>
    Response.json(
      {
        error: {
          code: "LAST_ACTIVE_ADMIN",
          message: "Conflit",
          requestId: "ref-qa",
        },
      },
      { status: 409 }
    )
  )
  await assert.rejects(
    setAccountStatus(data.id, false),
    (error) =>
      error instanceof ApiError &&
      error.status === 409 &&
      error.code === "LAST_ACTIVE_ADMIN" &&
      error.info.requestId === "ref-qa"
  )
})

test("profil : le client ne transmet que les champs fournis, y compris les valeurs null", async (t) => {
  const data = {
    phone: null,
    position: "Enseignante",
    department: null,
    bio: null,
  }
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data })
  )
  assert.deepEqual(await getProfile(), data)
  const changes = { phone: null, position: "Enseignante" }
  assert.deepEqual(await updateProfile(changes), data)
  const [url, options] = fetch.mock.calls[1].arguments as unknown as [
    string,
    RequestInit,
  ]
  assert.equal(url, "/api/v1/me/profile")
  assert.equal(options.method, "PATCH")
  assert.deepEqual(JSON.parse(String(options.body)), changes)
  assert.equal(options.credentials, "same-origin")

  fetch.mock.mockImplementationOnce(async () =>
    Response.json(
      { error: { code: "TOO_MANY_ATTEMPTS", message: "Attendre" } },
      { status: 429, headers: { "Retry-After": "8" } }
    )
  )
  await assert.rejects(
    getProfile(),
    (error) =>
      error instanceof ApiError &&
      error.status === 429 &&
      error.retryAfter === "8"
  )
})
