import { randomUUID } from "node:crypto"

import { expect, test } from "@playwright/test"

import type { Page } from "@playwright/test"

const password = process.env.SEED_DEMO_PASSWORD

async function signIn(page: Page, email: string, path: string, lang = "fr") {
  if (!password)
    throw new Error("Configurez SEED_DEMO_PASSWORD sur la base de recette.")
  const destination = `/${lang}/${path}`
  await page.goto(`/${lang}/sign-in?next=${encodeURIComponent(destination)}`)
  await page.locator("#email").fill(email)
  await page.locator("#password").fill(password)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(new RegExp(`${destination}$`))
}

function origin(page: Page) {
  return { Origin: new URL(page.url()).origin }
}

test("comptes : la création, le lien membre, les rôles et le statut pilotent l’accès réel", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, "admin@comite.test", "users")
  const unique = randomUUID().slice(0, 8)
  const email = `qa-compte-${unique}@example.test`
  const memberName = `Membre comptes ${unique}`
  const seatResponse = await page.request.post("/api/v1/seats", {
    headers: origin(page),
    data: { label: `Recette comptes ${unique}` },
  })
  expect(seatResponse.status()).toBe(201)
  const { data: seat } = await seatResponse.json()
  const memberResponse = await page.request.post("/api/v1/members", {
    headers: origin(page),
    data: {
      fullName: memberName,
      email: `qa-annuaire-${unique}@example.test`,
      mandate: {
        seatId: seat.id,
        function: "MEMBER",
        kind: "TITULAR",
        startDate: "2040-01-01",
        endDate: "2040-01-31",
      },
    },
  })
  expect(memberResponse.status()).toBe(201)
  const { data: member } = await memberResponse.json()

  await page.getByLabel("Prénom", { exact: true }).fill("Camille")
  await page.getByLabel("Nom", { exact: true }).fill(`Recette ${unique}`)
  await page
    .getByLabel("Adresse e-mail", { exact: true })
    .fill(email.toUpperCase())
  await page.getByLabel("Mot de passe initial").fill(password!)
  await page.getByLabel("Rechercher un membre").fill(memberName)
  await page.locator("#user-member").click()
  await page.getByRole("option", { name: new RegExp(memberName) }).click()
  const creation = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/accounts") &&
      response.request().method() === "POST"
  )
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
  const created = await creation
  expect(created.status()).toBe(201)
  const { data: account } = await created.json()
  expect(account).toMatchObject({
    email,
    role: "MEMBER",
    isActive: true,
    member: { id: member.id },
  })
  expect(account).not.toHaveProperty("password")
  expect(account).not.toHaveProperty("passwordHash")
  await expect(page.getByText(email, { exact: true })).toBeVisible()
  const detail = await page.request.get(`/api/v1/members/${member.id}`)
  expect((await detail.json()).data.account.id).toBe(account.id)

  const other = await browser.newContext({ baseURL })
  try {
    const reader = await other.newPage()
    await signIn(reader, email, "profile")
    await expect(reader.locator("#profile-email")).toHaveValue(email)
    expect((await reader.request.get("/api/v1/accounts")).status()).toBe(403)

    await page
      .getByRole("button", { name: `Modifier ${email}`, exact: true })
      .click()
    await expect(page.getByLabel("Mot de passe initial")).toHaveCount(0)
    await page.locator("#user-role").click()
    await page
      .getByRole("option", { name: "Responsable des archives", exact: true })
      .click()
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
    await expect(
      page.getByText("Compte modifié.", { exact: true })
    ).toBeVisible()
    expect((await reader.request.get("/api/v1/me")).status()).toBe(401)
    await signIn(reader, email, "profile")
    expect(
      (await (await reader.request.get("/api/v1/me")).json()).data.role
    ).toBe("ARCHIVIST")
    await reader.goto("/fr/users")
    await expect(
      reader.getByText("Accès non autorisé", { exact: true })
    ).toBeVisible()

    await page
      .getByRole("button", { name: `Désactiver ${email}`, exact: true })
      .click()
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Désactiver", exact: true })
      .click()
    await expect(
      page.getByRole("button", { name: `Activer ${email}`, exact: true })
    ).toBeVisible()
    expect((await reader.request.get("/api/v1/me")).status()).toBe(401)
    expect(
      (
        await reader.request.post("/api/v1/auth/sign-in", {
          headers: origin(reader),
          data: { email, password },
        })
      ).status()
    ).toBe(401)

    await page
      .getByRole("button", { name: `Activer ${email}`, exact: true })
      .click()
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Activer", exact: true })
      .click()
    await expect(
      page.getByRole("button", { name: `Désactiver ${email}`, exact: true })
    ).toBeVisible()
    expect((await reader.request.get("/api/v1/me")).status()).toBe(401)
    await signIn(reader, email, "profile")
    await expect(reader.locator("#profile-email")).toHaveValue(email)
  } finally {
    await other.close()
  }
})

test("comptes : le renommage dans sa propre session et la reconnexion après changement d’e-mail", async ({
  page,
}) => {
  await signIn(page, "admin@comite.test", "users")
  const unique = randomUUID().slice(0, 8)
  const email = `qa-admin-${unique}@example.test`
  const newEmail = `qa-admin-renomme-${unique}@example.test`
  const response = await page.request.post("/api/v1/accounts", {
    headers: origin(page),
    data: {
      firstName: "Mona",
      lastName: "Recette",
      email,
      role: "ADMIN",
      password,
    },
  })
  expect(response.status()).toBe(201)
  await signIn(page, email, "users")
  await page
    .getByRole("button", { name: `Modifier ${email}`, exact: true })
    .click()
  await expect(page.getByLabel("Prénom", { exact: true })).toHaveValue("Mona")
  await page.getByLabel("Prénom", { exact: true }).fill("Salma")
  const revalidation = page.waitForResponse(
    async (result) =>
      result.url().endsWith("/api/v1/me") &&
      result.ok() &&
      (await result.json()).data.firstName === "Salma"
  )
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
  await revalidation
  const userMenu = page.locator('button[aria-label="Profil"]:visible').first()
  await userMenu.click()
  await expect(
    page.getByRole("menu").getByText("Salma Recette", { exact: true })
  ).toBeVisible()
  await page.keyboard.press("Escape")

  await page
    .getByRole("button", { name: `Modifier ${email}`, exact: true })
    .click()
  await page.getByLabel("Adresse e-mail", { exact: true }).fill(newEmail)
  await expect(
    page.getByText(/Cette modification révoquera vos sessions/)
  ).toBeVisible()
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click()
  await expect(page).toHaveURL(/\/fr\/sign-in\?.*reason=session/)
  await expect(
    page.getByRole("heading", { name: "Comptes et rôles" })
  ).toHaveCount(0)
  await signIn(page, newEmail, "profile")
  await expect(page.locator("#profile-first-name")).toHaveValue("Salma")
  await expect(page.locator("#profile-email")).toHaveValue(newEmail)
  await page.goto("/ar/users")
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
  await expect(
    page.getByRole("heading", { name: "الحسابات والأدوار" })
  ).toBeVisible()
  await expect(page.getByLabel("الدور", { exact: true })).toBeVisible()
})

test("profil : sauvegarde partielle et réinitialisation persistent dans une seconde session", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = "yanis@comite.test"
  await page.addInitScript(() => {
    localStorage.setItem(
      "devrangers:profil:v2:ancien-compte",
      JSON.stringify({ phone: "0999999999" })
    )
    localStorage.setItem("comite-scientifique:accounts:v1", "[]")
  })
  await signIn(page, email, "profile")
  const reset = page.getByRole("button", { name: "Réinitialiser", exact: true })
  const save = page.getByRole("button", { name: "Enregistrer", exact: true })
  await expect(reset).toBeEnabled()
  await reset.click()
  await expect(page.getByText("Le profil a été réinitialisé.")).toBeVisible()
  expect(
    await page.evaluate(() =>
      localStorage.getItem("devrangers:profil:v2:ancien-compte")
    )
  ).toBeNull()
  expect(
    await page.evaluate(() =>
      localStorage.getItem("comite-scientifique:accounts:v1")
    )
  ).toBeNull()
  await expect(page.locator("#profile-phone")).toHaveValue("")
  await expect(page.locator("#profile-email")).toHaveAttribute("readonly", "")
  await page.locator("#profile-phone").fill("0551234567")
  await page.locator("#profile-department").fill("Informatique")
  await save.click()
  await expect(
    page.getByText("Vos informations ont été enregistrées.")
  ).toBeVisible()

  const other = await browser.newContext({ baseURL })
  try {
    const second = await other.newPage()
    await signIn(second, email, "profile", "ar")
    await expect(second.locator("html")).toHaveAttribute("dir", "rtl")
    await expect(second.getByLabel("الاسم الأول", { exact: true })).toHaveValue(
      "Yanis"
    )
    await expect(second.locator("#profile-phone")).toHaveValue("0551234567")
    await expect(second.locator("#profile-department")).toHaveValue(
      "Informatique"
    )
    const patch = page.waitForRequest(
      (request) =>
        request.url().endsWith("/api/v1/me/profile") &&
        request.method() === "PATCH"
    )
    await page.locator("#profile-phone").fill("")
    await save.click()
    expect((await patch).postDataJSON()).toEqual({ phone: null })
    await expect(
      page.getByText("Vos informations ont été enregistrées.")
    ).toBeVisible()
    await second.reload()
    await expect(second.locator("#profile-department")).toHaveValue(
      "Informatique"
    )
    await expect(second.locator("#profile-phone")).toHaveValue("")
    await reset.click()
    await expect(page.getByText("Le profil a été réinitialisé.")).toBeVisible()
    await second.reload()
    await expect(second.locator("#profile-department")).toHaveValue("")
    expect(
      (await (await second.request.get("/api/v1/me/profile")).json()).data
    ).toEqual({
      phone: null,
      position: null,
      department: null,
      bio: null,
    })
    await signIn(second, "secretaire@comite.test", "profile", "en")
    await expect(second.locator("#profile-email")).toHaveValue(
      "secretaire@comite.test"
    )
    await expect(second.getByLabel("First name", { exact: true })).toHaveValue(
      "Lina"
    )
  } finally {
    await other.close()
  }
})
