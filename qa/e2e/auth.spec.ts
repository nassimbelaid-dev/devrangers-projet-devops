import { expect, test } from "@playwright/test"

test("connexion, persistance, déconnexion et révocation réelle", async ({
  page,
  context,
  playwright,
  baseURL,
}) => {
  const password = process.env.SEED_DEMO_PASSWORD
  if (!password || !baseURL)
    throw new Error("Configurez le seed et l’URL de recette.")
  await page.goto("/fr/profile?source=qa")
  await expect(page).toHaveURL(/\/fr\/sign-in\?next=/)
  await expect(page.locator("#email")).toHaveValue("")
  await expect(page.locator("#password")).toHaveValue("")

  await page.locator("#email").fill("membre@comite.test")
  await page.locator("#password").fill(password + "incorrect")
  await page.locator('button[type="submit"]').click()
  await expect(
    page.getByRole("alert").filter({ hasText: "incorrect" })
  ).toBeVisible()

  await page.locator("#password").fill(password)
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(/\/fr\/profile\?source=qa$/)
  await expect(page.locator("#profile-email")).toHaveValue("membre@comite.test")
  const { data } = await (await page.request.get("/api/v1/me")).json()
  expect(data.role).toBe("MEMBER")
  expect(data.capabilities).toContain("ballots.vote")
  expect(data).not.toHaveProperty("passwordHash")
  expect(data).not.toHaveProperty("token")

  const cookie = (await context.cookies()).find((item) =>
    item.name.endsWith("comite_session")
  )
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" })
  const tab = await context.newPage()
  await tab.goto("/fr/profile")
  await expect(tab.locator("#profile-email")).toHaveValue("membre@comite.test")
  await tab.reload()
  await expect(tab.locator("#profile-email")).toHaveValue("membre@comite.test")
  await tab.close()
  expect(
    await page.evaluate(() => ({
      cookie: document.cookie.includes("comite_session"),
      legacy: localStorage.getItem("comite-scientifique:static-auth:v2"),
    }))
  ).toEqual({ cookie: false, legacy: null })

  await page.route("**/api/v1/me", (route) => route.abort())
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "La vérification de la session a échoué" })
  ).toBeVisible()
  await expect(page.locator("#profile-email")).toHaveCount(0)
  await page.unroute("**/api/v1/me")
  await page.getByRole("button", { name: "Réessayer" }).click()
  await expect(page.locator("#profile-email")).toHaveValue("membre@comite.test")

  await page.getByRole("button", { name: "Profil", exact: true }).click()
  await page.getByRole("menuitem", { name: /déconnexion|déconnecter/i }).click()
  await expect(page).toHaveURL(/\/fr\/sign-in$/)
  expect((await page.request.get("/api/v1/me")).status()).toBe(401)
  expect(
    (await context.cookies()).some((item) =>
      item.name.endsWith("comite_session")
    )
  ).toBe(false)

  const separate = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Cookie: `${cookie!.name}=${cookie!.value}` },
  })
  try {
    expect((await separate.get("/api/v1/me")).status()).toBe(401)
  } finally {
    await separate.dispose()
  }
  await page.goto("/fr/profile")
  await expect(page).toHaveURL(/\/fr\/sign-in\?next=/)
})
