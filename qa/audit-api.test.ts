import assert from "node:assert/strict"
import test from "node:test"

import type { AuditEventDto } from "../src/lib/api/audit"

import {
  getAuditFilters,
  listAuditEvents,
  listAuditSearchCandidates,
} from "../src/lib/api/audit"

import {
  auditDayBoundary,
  auditDetailLines,
  matchesAuditSearch,
  normalizeAuditSearch,
} from "../src/features/audit/presentation"

test("combine les filtres d’audit, la session et les bornes absolues encodées", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [], page: { number: 2, size: 10, total: 11 } })
  )
  await getAuditFilters()
  const page = await listAuditEvents({
    actorAccountId: "4621c35a-7313-4905-9b31-f304335eff3e",
    from: "2028-02-29T00:00:00+01:00",
    operation: "SEAT_UPDATED",
    entityType: "SEAT",
    page: 2,
    pageSize: 10,
  })
  assert.equal(page.page.total, 11)
  assert.deepEqual(
    fetch.mock.calls.map(({ arguments: [url, init] }) => {
      assert.equal(init?.credentials, "same-origin")
      assert.equal(init?.cache, "no-store")
      assert.equal(init?.method ?? "GET", "GET")
      return url
    }),
    [
      "/api/v1/audit-events/filters",
      "/api/v1/audit-events?actorAccountId=4621c35a-7313-4905-9b31-f304335eff3e&from=2028-02-29T00%3A00%3A00%2B01%3A00&operation=SEAT_UPDATED&entityType=SEAT&page=2&pageSize=10",
    ]
  )
})

test("cherche sur toutes les pages du périmètre filtré", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    const params = new URL(url, "http://localhost").searchParams
    assert.equal(params.get("entityType"), "SEAT")
    const number = Number(params.get("page") ?? 1)
    return Response.json({
      data:
        number === 1 ? [{ id: "first" }] : [{ id: "first" }, { id: "last" }],
      page: { number, size: 100, total: 101 },
    })
  })
  const events = await listAuditSearchCandidates(
    { entityType: "SEAT" },
    new AbortController().signal
  )
  assert.deepEqual(
    events.map(({ id }) => id),
    ["first", "last"]
  )
  assert.equal(fetch.mock.callCount(), 2)
})

test("convertit les jours civils d’Alger avec une borne finale inclusive", () => {
  assert.equal(auditDayBoundary("2028-02-29"), "2028-02-28T23:00:00.000Z")
  assert.equal(auditDayBoundary("2028-02-29", true), "2028-02-29T23:00:00.000Z")
  assert.equal(auditDayBoundary("2028-12-31", true), "2028-12-31T23:00:00.000Z")
  assert.equal(auditDayBoundary("2028-02-30"), null)
  assert.equal(auditDayBoundary(""), undefined)
})

test("recherche les noms, codes et détails affichés avec les accents normalisés", () => {
  const event: AuditEventDto = {
    id: "audit",
    entityId: "action-id",
    entityType: "action",
    operation: "ACTION_STATUS_CHANGED",
    occurredAt: "2028-02-28T23:00:00Z",
    actorAccountId: "account-id",
    actor: {
      currentName: "André Exemple",
      currentRole: "ADMIN",
      isActive: false,
    },
    details: { previousStatus: "IN_PROGRESS", status: "DONE" },
  }
  const t = (key: string) => (key === "Terminée" ? "Completed" : key)
  for (const query of [
    "andre",
    "ACTION_STATUS_CHANGED",
    "action-id",
    "completed",
  ]) {
    assert.ok(matchesAuditSearch(event, normalizeAuditSearch(query), t), query)
  }
  assert.equal(
    matchesAuditSearch(event, normalizeAuditSearch("inexistant"), t),
    false
  )
  assert.deepEqual(auditDetailLines(event.details, t), [
    { key: "status", label: "Statut", value: "En cours → Completed" },
  ])
})
