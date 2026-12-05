import assert from "node:assert/strict"
import test from "node:test"

import { ApiError } from "../src/lib/api/client"
import * as committee from "../src/lib/api/committee"

test("le client comité respecte les routes, la pagination et les corps JSON", async (t) => {
  const pagination = { data: [], page: { number: 2, size: 25, total: 26 } }
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: pagination })
  )
  const cancellation = new AbortController()
  assert.deepEqual(
    await committee.listMembers(
      { q: "A & B", function: "MEMBER", status: "ended", page: 2 },
      cancellation.signal
    ),
    pagination
  )

  const mandate = {
    seatId: "seat-id",
    function: "MEMBER",
    kind: "SUBSTITUTE",
    startDate: "2032-01-01",
    endDate: "2032-01-31",
  } as const
  const member = {
    fullName: "Membre test",
    email: "membre@example.test",
    mandate,
  }
  await committee.createMember(member)
  await committee.getMember("member-id")
  await committee.updateMember("member-id", { notes: null })
  await committee.listMemberMandates("member-id")
  await committee.createMandate("member-id", mandate)
  await committee.updateMandate("mandate-id", { startDate: "2032-01-02" })
  await committee.listSeats("2032-01-02")
  await committee.createSeat({ label: "Siège A" })
  await committee.updateSeat("seat-id", { label: "Siège B" })
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 204 })
  )
  assert.equal(await committee.deleteMember("member-id"), undefined)

  const calls = fetch.mock.calls.map(
    (call) => call.arguments as unknown as [string, RequestInit]
  )
  assert.deepEqual(
    calls.map(([path, options]) => [
      path,
      options.method ?? "GET",
      options.body === undefined ? null : JSON.parse(String(options.body)),
    ]),
    [
      [
        "/api/v1/members?q=A+%26+B&function=MEMBER&status=ended&page=2",
        "GET",
        null,
      ],
      ["/api/v1/members", "POST", member],
      ["/api/v1/members/member-id", "GET", null],
      ["/api/v1/members/member-id", "PATCH", { notes: null }],
      ["/api/v1/members/member-id/mandates", "GET", null],
      ["/api/v1/members/member-id/mandates", "POST", mandate],
      ["/api/v1/mandates/mandate-id", "PATCH", { startDate: "2032-01-02" }],
      ["/api/v1/seats?asOf=2032-01-02", "GET", null],
      ["/api/v1/seats", "POST", { label: "Siège A" }],
      ["/api/v1/seats/seat-id", "PATCH", { label: "Siège B" }],
      ["/api/v1/members/member-id", "DELETE", null],
    ]
  )
  assert.ok(
    calls.every(
      ([, options]) =>
        options.credentials === "same-origin" && options.cache === "no-store"
    )
  )
  cancellation.abort()
  assert.equal(calls[0][1].signal?.aborted, true)
})

test("le client comité transmet les erreurs métier et leur référence", async (t) => {
  const error = {
    code: "CONFLICT",
    message: "Chevauchement de mandat interdit.",
    requestId: "ref-test",
  }
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error }, { status: 409 })
  )
  await assert.rejects(
    committee.updateMandate("mandate-id", { endDate: "2032-01-30" }),
    (failure) =>
      failure instanceof ApiError &&
      failure.status === 409 &&
      failure.info.requestId === error.requestId &&
      failure.message === error.message
  )
})
