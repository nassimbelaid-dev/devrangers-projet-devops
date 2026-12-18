import { randomUUID } from "node:crypto"

import { expect, test } from "@playwright/test"

import type { APIRequestContext } from "@playwright/test"
import type { SessionUserDto } from "../../src/lib/api/auth"

async function signIn(
  request: APIRequestContext,
  origin: string,
  account: string
) {
  const password = process.env.SEED_DEMO_PASSWORD
  if (!password) throw new Error("Configurez SEED_DEMO_PASSWORD.")
  const response = await request.post("/api/v1/auth/sign-in", {
    headers: { Origin: origin },
    data: { email: `${account}@comite.test`, password },
  })
  await expect(response).toBeOK()
  return (await response.json()).data.user as SessionUserDto
}

test("un avis réel synchronise la cloche, le détail et les archives personnelles", async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(150_000)
  const origin = new URL(baseURL!).origin
  await signIn(request, origin, "secretaire")
  const user = await signIn(page.request, origin, "membre")
  expect(user.member).not.toBeNull()
  await page.goto("/fr/notifications")
  const bell = page
    .getByRole("button", { name: /^Notifications, \d+ / })
    .first()
  await expect(bell).toBeVisible({ timeout: 45_000 })
  const before = await page.request.get("/api/v1/notifications/summary")
  await expect(before).toBeOK()
  const unread = (await before.json()).data.unreadCount as number

  const title = `Action notifications ${randomUUID()}`
  const action = await request.post("/api/v1/actions", {
    headers: { Origin: origin },
    data: { title, assigneeMemberId: user.member!.id, dueDate: "2099-12-20" },
  })
  await expect(action).toBeOK()
  const actionId = (await action.json()).data.id

  const inbox = await page.request.get("/api/v1/notifications?category=ACTIONS")
  await expect(inbox).toBeOK()
  const { data } = await inbox.json()
  const notice = data.find((item: { title: string }) => item.title === title)
  expect(notice).toBeTruthy()
  expect(
    (await request.get(`/api/v1/notifications/${notice.id}`)).status()
  ).toBe(404)

  await bell.click()
  const recent = page.getByRole("link", { name: new RegExp(title) })
  await expect(recent).toHaveAttribute("href", `/fr/actions?action=${actionId}`)
  await expect(bell).toHaveAccessibleName(
    new RegExp(`^Notifications, ${unread + 1} `)
  )
  await page.keyboard.press("Escape")

  const entry = page.getByRole("button", { name: title, exact: true })
  await entry.click()
  const detail = page.getByRole("dialog")
  await expect(detail.getByRole("heading", { name: title })).toBeVisible()
  await expect(
    detail.getByRole("button", { name: "Marquer non lue" })
  ).toBeEnabled()
  await detail.getByRole("button", { name: "Archiver", exact: true }).click()
  await expect(detail).toBeHidden()
  await expect(bell).toHaveAccessibleName(
    new RegExp(`^Notifications, ${unread} `)
  )
  await expect(entry).toHaveCount(0)

  const archived = await page.request.get("/api/v1/notifications?view=archived")
  await expect(archived).toBeOK()
  expect((await archived.json()).data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: notice.id,
        archivedAt: expect.any(String),
      }),
    ])
  )
  await page.getByRole("tab", { name: "Archives", exact: true }).click()
  await expect(entry).toBeVisible()
  const row = page.getByRole("listitem").filter({ has: entry })
  await row.getByTitle("Restaurer la notification").click()
  await expect(entry).toHaveCount(0)
  await page.getByRole("tab", { name: "Toutes", exact: true }).click()
  await expect(entry).toBeVisible()
})
