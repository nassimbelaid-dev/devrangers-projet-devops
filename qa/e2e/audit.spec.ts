import { randomUUID } from "node:crypto"

import { expect, test } from "@playwright/test"

import type { APIRequestContext } from "@playwright/test"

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
  return (await response.json()).data.user.id as string
}

test("consulte et filtre le journal PostgreSQL sous le seul rôle administrateur", async ({
  page,
  browser,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin
  const admin = await signIn(page.request, origin, "admin")
  const algerDay = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Algiers",
  })
  const firstDay = algerDay.format(new Date())
  const fixture = randomUUID()
  const seats: string[] = []
  for (let index = 0; index < 11; index++) {
    const created = await page.request.post("/api/v1/seats", {
      headers: { Origin: origin },
      data: { label: `Audit ${fixture} ${index}` },
    })
    await expect(created).toBeOK()
    seats.push((await created.json()).data.id)
  }
  const oldest = seats[0]
  const update = await page.request.patch(`/api/v1/seats/${oldest}`, {
    headers: { Origin: origin },
    data: { label: `Audit ${fixture} modifié` },
  })
  await expect(update).toBeOK()

  await page.goto("/fr/audit")
  await expect(
    page.getByRole("heading", { name: "Journal d’audit" })
  ).toBeVisible()
  await page.getByLabel("Utilisateur", { exact: true }).selectOption(admin)
  await page.getByLabel("Module", { exact: true }).selectOption("SEAT")
  await page
    .getByLabel("Opération", { exact: true })
    .selectOption("SEAT_CREATED")
  await page.getByLabel("Du", { exact: true }).fill(firstDay)
  await page.getByLabel("Au", { exact: true }).fill(algerDay.format(new Date()))
  await expect(page.getByText("Page 1 sur 2")).toBeVisible()
  await expect(page.getByText(oldest, { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Suivant" }).click()
  await expect(page.getByText(oldest, { exact: true })).toBeVisible()

  await page.getByLabel("Rechercher", { exact: true }).fill(oldest)
  await expect(page.getByText("Page 1 sur 1")).toBeVisible()
  await expect(page.getByText(oldest, { exact: true })).toBeVisible()
  await page
    .getByLabel("Opération", { exact: true })
    .selectOption("SEAT_UPDATED")
  const row = page.getByRole("row").filter({ hasText: oldest })
  await expect(row.getByText("Champs modifiés", { exact: true })).toBeVisible()
  await expect(row).toContainText("Libellé")

  const member = await browser.newContext({ baseURL: origin })
  try {
    await signIn(member.request, origin, "membre")
    const memberPage = await member.newPage()
    await memberPage.goto("/fr/audit")
    await expect(memberPage.getByText("Accès non autorisé")).toBeVisible()
    for (const path of [
      "/api/v1/audit-events",
      "/api/v1/audit-events/filters",
    ]) {
      expect((await member.request.get(path)).status()).toBe(403)
    }
  } finally {
    await member.close()
  }
})
