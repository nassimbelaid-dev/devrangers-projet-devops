import assert from "node:assert/strict"
import test from "node:test"

import type { NotificationDto } from "../src/lib/api/notifications"

import {
  getNotification,
  getNotificationSummary,
  listNotificationView,
  markAllNotificationsRead,
  updateNotification,
} from "../src/lib/api/notifications"

import {
  notificationHref,
  notificationTitle,
} from "../src/features/notifications/utils"

test("utilise la session courante et le contrat des écritures personnelles", async (t) => {
  const summary = { unreadCount: 0, recent: [] }
  const requests = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, _init: RequestInit) => Response.json({ data: summary })
  )
  assert.deepEqual(await getNotificationSummary(), summary)
  await getNotification("avis/1")
  await updateNotification("avis/1", { read: false, archived: false })
  assert.deepEqual(await markAllNotificationsRead(), summary)
  assert.deepEqual(
    requests.mock.calls.map(({ arguments: [url, init] }) => {
      assert.ok(init)
      assert.equal(init.credentials, "same-origin")
      assert.equal(init.cache, "no-store")
      return [url, init.method ?? "GET", init.body ?? null]
    }),
    [
      ["/api/v1/notifications/summary", "GET", null],
      ["/api/v1/notifications/avis%2F1", "GET", null],
      [
        "/api/v1/notifications/avis%2F1",
        "PATCH",
        '{"read":false,"archived":false}',
      ],
      ["/api/v1/notifications/mark-all-read", "POST", null],
    ]
  )
})

test("assemble les pages d’archives sans dupliquer une ligne déplacée", async (t) => {
  const requests = t.mock.method(globalThis, "fetch", async (url: string) => {
    const page = Number(
      new URL(url, "http://localhost").searchParams.get("page") ?? 1
    )
    return Response.json({
      data: page === 1 ? [{ id: "1" }] : [{ id: "1" }, { id: "2" }],
      page: { number: page, size: 100, total: 101 },
    })
  })
  const { items, total } = await listNotificationView(
    "archived",
    new AbortController().signal
  )
  assert.equal(total, 101)
  assert.deepEqual(
    items.map(({ id }) => id),
    ["1", "2"]
  )
  assert.deepEqual(
    requests.mock.calls.map(({ arguments: [url] }) => url),
    [
      "/api/v1/notifications?view=archived&pageSize=100",
      "/api/v1/notifications?view=archived&page=2&pageSize=100",
    ]
  )
})

test("reprend le texte persistant et construit uniquement les liens métier disponibles", () => {
  const notice: NotificationDto = {
    id: "avis",
    title: "Titre du serveur",
    kind: "CONVOCATION",
    category: "MEETINGS",
    priority: "NORMALE",
    preview: "",
    senderName: null,
    createdAt: "2027-01-01T10:00:00.000Z",
    readAt: null,
    archivedAt: null,
    target: null,
    titleKey: "cle-inconnue",
    messageKey: null,
    templateValues: null,
  }
  assert.equal(
    notificationTitle(notice, (key) => key),
    notice.title
  )
  assert.equal(
    notificationTitle({ ...notice, title: "toString" }, () => {
      assert.fail("Seules les clés du catalogue sont traduites.")
    }),
    "toString"
  )
  assert.equal(notificationHref(null, "fr"), null)
  assert.equal(
    notificationHref({ type: "MINUTES", id: "pv" }, "fr"),
    "/fr/documents?minutes=pv"
  )
  assert.equal(
    notificationHref({ type: "MEETING", id: "r/1" }, "fr"),
    "/fr/meetings?meeting=r%2F1"
  )
  assert.equal(
    notificationHref({ type: "AGENDA", id: "p1" }, "en"),
    "/en/agenda?proposal=p1"
  )
  assert.equal(
    notificationHref({ type: "DECISION", id: "d1" }, "ar"),
    "/ar/actions?decision=d1"
  )
  assert.equal(
    notificationHref({ type: "BALLOT", id: "s1" }, "fr"),
    "/fr/votes?ballot=s1"
  )
  assert.equal(
    notificationHref({ type: "ACTION", id: "a1" }, "fr"),
    "/fr/actions?action=a1"
  )
})
