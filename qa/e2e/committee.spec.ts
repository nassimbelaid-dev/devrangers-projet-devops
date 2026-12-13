import { randomUUID } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

import { expect, test } from "@playwright/test"

import type { Page } from "@playwright/test"

const lang = "fr"

async function signIn(
  page: Page,
  account: string,
  locale = lang,
  route = "/dashboards/analytics"
) {
  await page.goto(
    `/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${route}`)}`
  )
  const password = process.env.SEED_DEMO_PASSWORD
  if (!password)
    throw new Error("Configurez SEED_DEMO_PASSWORD pour les tests navigateur.")
  await page.locator("#email").fill(account + "@comite.test")
  await page.locator("#password").fill(password)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(
    new RegExp(`/${locale}${route.split("?")[0]}(?:\\?|$)`),
    { timeout: 40000 }
  )
}
test.beforeEach(async ({ page }) => {
  await signIn(page, "secretaire")
})
const pages = [
  ["tableau-de-bord", "/dashboards/analytics"],
  ["reunions", "/meetings"],
  ["membres", "/members"],
  ["decisions-actions", "/actions"],
  ["votes", "/votes"],
  ["documents-pv", "/documents"],
  ["ordre-du-jour", "/agenda"],
  ["notifications", "/notifications"],
  ["profil", "/profile"],
] as const

for (const [name, route] of pages) {
  test(`${name} : chargement et responsive`, async ({ page }, testInfo) => {
    const crashes: string[] = []
    page.on("pageerror", (error) => crashes.push(error.message))
    const response = await page.goto(`/${lang}${route}`, {
      waitUntil: "domcontentloaded",
    })
    expect(response?.status(), `HTTP ${route}`).toBeLessThan(400)
    await expect(
      page.locator("h1").first(),
      `Titre principal de ${route}`
    ).toBeVisible()

    // Attend la stabilisation des polices et du rendu client, sans dépendre du networkidle.
    await page.evaluate(() => document.fonts.ready.then(() => true))
    const overflow = await page.evaluate(() =>
      Math.max(
        0,
        document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      )
    )
    expect(
      overflow,
      `Débordement horizontal sur ${route} : ${overflow}px`
    ).toBeLessThanOrEqual(2)

    if (process.env.QA_CAPTURE === "1") {
      const dir = path.resolve("qa/rapports/captures")
      fs.mkdirSync(dir, { recursive: true })
      await page.screenshot({
        path: path.join(dir, `${testInfo.project.name}-${name}.png`),
        fullPage: true,
        animations: "disabled",
      })
    }
    expect(crashes, `Erreurs JavaScript dans ${route}`).toEqual([])
  })
}

// Ces tests portent sur les contrôles existants, sans réécriture des modules.
test("profil : identité réelle et informations persistées après rechargement", async ({
  page,
}) => {
  await page.goto(`/${lang}/profile`)
  await expect(page.locator("#profile-first-name")).toHaveValue("Lina")
  await expect(page.locator("#profile-last-name")).toHaveValue("Amrane")
  await expect(page.locator("#profile-email")).toHaveValue(
    "secretaire@comite.test"
  )
  await expect(page.locator("#profile-email")).toHaveAttribute("readonly", "")
  const input = page.locator("#profile-phone")
  await expect(input).toBeEnabled()
  const phone =
    (await input.inputValue()) === "0550000000" ? "0550000001" : "0550000000"
  await input.fill(phone)
  const patch = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/me/profile") &&
      response.request().method() === "PATCH"
  )
  await page.getByRole("button", { name: /Enregistrer/i }).click()
  expect((await patch).status()).toBe(200)
  await expect(
    page.getByText(/informations ont été enregistrées/i)
  ).toBeVisible()
  await page.reload()
  await expect(page.locator("#profile-first-name")).toHaveValue("Lina")
  await expect(input).toHaveValue(phone)
})

test("notifications : compteur navbar lié au centre", async ({ page }) => {
  await page.goto(`/${lang}/meetings?meeting=r2`)
  page.once("dialog", (confirmation) => confirmation.accept())
  await page.getByRole("button", { name: "Envoyer les convocations" }).click()
  await expect(
    page.getByRole("button", { name: "Renvoyer les convocations" })
  ).toBeVisible()
  await page.goto(`/${lang}/notifications`)
  const bell = page
    .locator('button[aria-label^="Notifications,"]:visible')
    .first()
  await expect(bell).toBeVisible()
  await bell.click()
  const popup = page.getByRole("dialog")
  const markRead = popup.getByRole("button", { name: "Tout marquer comme lu" })
  await expect(markRead).toBeVisible()
  if (await markRead.isEnabled()) await markRead.click()
  await expect(bell).toHaveAttribute("aria-label", /Notifications, 0 non lue/)
  await popup
    .getByRole("link", { name: /Voir toutes les notifications/i })
    .click()
  await expect(page).toHaveURL(new RegExp(`/${lang}/notifications$`))
})

test("réunions : ouverture du formulaire de création", async ({ page }) => {
  await page.goto(`/${lang}/meetings`)
  await page.getByRole("button", { name: /Nouvelle réunion/i }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  const width = await dialog.evaluate((el) => el.getBoundingClientRect().width)
  expect(width, "La fenêtre doit tenir dans le viewport").toBeLessThanOrEqual(
    page.viewportSize()!.width - 12
  )
  await expect(dialog.getByRole("tab", { name: /Participants/i })).toBeVisible()
  await expect(dialog.getByRole("tab", { name: /Ordre du jour/i })).toHaveCount(
    0
  )
})

test("sièges : occupation PostgreSQL aux bornes inclusives et consultation en lecture seule", async ({
  page,
}) => {
  await page.goto("/fr/members")
  await expect(
    page.getByRole("button", { name: "Ajouter un membre" })
  ).toHaveCount(0)
  await page.getByRole("button", { name: "Sièges et suppléances" }).click()
  await expect(
    page.getByRole("button", { name: "Ajouter un siège" })
  ).toHaveCount(0)
  const seat = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("heading", { name: "Siège 06" }),
  })
  const date = page.getByLabel("Occupation à la date du")
  await date.fill("2026-06-30")
  await expect(seat.getByText("Occupé", { exact: true })).toBeVisible()
  await seat.getByRole("button", { name: "Fares Mezi" }).click()
  const dialog = page.getByRole("dialog")
  await expect(
    dialog.getByRole("heading", { name: "Fares Mezi" })
  ).toBeVisible()
  await dialog.getByRole("tab", { name: "Historique des mandats" }).click()
  await expect(dialog.getByText("01/09/2023 — 30/06/2026")).toBeVisible()
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click()
  await date.fill("2026-07-01")
  await expect(seat.getByText("Vacant", { exact: true })).toBeVisible()
})

test("comité : le cycle siège, membre et mandat persiste entre deux sessions", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  await signIn(page, "admin", "fr", "/members")
  const suffix = randomUUID().slice(0, 8)
  const seatLabel = `Recette ${suffix}`
  const email = `recette-${suffix}@example.test`
  const memberName = `Membre ${suffix}`
  const seatsTab = page.getByRole("button", { name: "Sièges et suppléances" })
  const dialog = page.getByRole("dialog")
  const seatCard = (label: string) =>
    page.locator('[data-slot="card"]').filter({
      has: page.getByRole("heading", { name: label, exact: true }),
    })
  const select = async (field: string, value: string) => {
    await page.locator(field).click()
    await page.getByRole("option", { name: value, exact: true }).click()
  }
  const submit = (name: string) =>
    dialog.getByRole("button", { name, exact: true }).click()

  await seatsTab.click()
  await page.getByRole("button", { name: "Ajouter un siège" }).click()
  await dialog.getByLabel("Libellé du siège *").fill(seatLabel)
  await submit("Enregistrer")
  await expect(
    seatCard(seatLabel).getByText("Vacant", { exact: true })
  ).toBeVisible()
  await seatCard(seatLabel)
    .getByRole("button", { name: `Modifier ${seatLabel}` })
    .click()
  const renamedSeat = seatLabel + " bis"
  await dialog.getByLabel("Libellé du siège *").fill(renamedSeat)
  await submit("Enregistrer")
  await expect(seatCard(renamedSeat)).toBeVisible()

  await page.getByRole("button", { name: "Annuaire des membres" }).click()
  await page.getByRole("button", { name: "Ajouter un membre" }).click()
  await dialog.getByLabel("Nom complet *").fill(memberName)
  await dialog.getByLabel("Adresse e-mail *").fill(email)
  await select("#mandate-seat", renamedSeat)
  await dialog.getByLabel("Début du mandat *").fill("2032-01-01")
  await dialog.getByLabel("Fin du mandat *").fill("2032-01-31")
  await submit("Ajouter le membre")
  await expect(dialog).toHaveCount(0)
  await page.getByRole("textbox", { name: "Rechercher un membre" }).fill(email)
  const row = page.getByRole("row").filter({ hasText: email })
  await expect(row.getByText("À venir", { exact: true })).toBeVisible()
  await row.getByRole("button", { name: `Modifier ${memberName}` }).click()
  const editedName = memberName + " modifié"
  await dialog.getByLabel("Nom complet *").fill(editedName)
  await submit("Enregistrer")
  await row.getByRole("button", { name: `Voir ${editedName}` }).click()
  await dialog.getByRole("tab", { name: "Historique des mandats" }).click()
  await submit("Ajouter un mandat")
  await select("#mandate-seat", renamedSeat)
  await select("#mandate-kind", "Suppléant")
  await dialog.getByLabel("Début du mandat *").fill("2032-01-31")
  await dialog.getByLabel("Fin du mandat *").fill("2032-02-28")
  await submit("Enregistrer")
  await expect(dialog.getByRole("alert")).toContainText(
    "Chevauchement de mandat interdit."
  )
  await dialog.getByLabel("Début du mandat *").fill("2032-02-01")
  await submit("Enregistrer")
  const substitute = dialog
    .locator("div.rounded-lg")
    .filter({ hasText: "Suppléant" })
  await expect(substitute.getByText("01/02/2032 — 28/02/2032")).toBeVisible()
  await substitute.getByRole("button", { name: "Modifier le mandat" }).click()
  await dialog.getByLabel("Fin du mandat *").fill("2032-02-29")
  await submit("Enregistrer")
  await expect(substitute.getByText("01/02/2032 — 29/02/2032")).toBeVisible()

  const other = await browser.newContext({ baseURL })
  try {
    const reader = await other.newPage()
    await signIn(reader, "membre", "fr", "/members")
    await reader.getByRole("button", { name: "Sièges et suppléances" }).click()
    await reader.getByLabel("Occupation à la date du").fill("2032-02-29")
    const persistedSeat = reader.locator('[data-slot="card"]').filter({
      has: reader.getByRole("heading", { name: renamedSeat, exact: true }),
    })
    await expect(
      persistedSeat.getByRole("button", { name: editedName })
    ).toBeVisible()
    await expect(
      persistedSeat.getByText("Vacant", { exact: true })
    ).toHaveCount(0)
  } finally {
    await other.close()
  }

  await submit("Fermer")
  await row.getByRole("button", { name: `Supprimer ${editedName}` }).click()
  await submit("Supprimer")
  await expect(row).toHaveCount(0)
  await page.reload()
  await page.getByRole("textbox", { name: "Rechercher un membre" }).fill(email)
  await expect(
    page.getByText("Aucun membre ne correspond à ces critères.")
  ).toBeVisible()
})

test("agenda : les membres invités lisent les propositions de leurs collègues", async ({
  page,
}) => {
  const title = "Répartition des encadrants"
  const route = "/agenda?meeting=r2"
  await signIn(page, "sara", "fr", route)
  const proposal = page.locator("article").filter({
    has: page.getByRole("heading", { name: title }),
  })
  await expect(proposal.getByRole("button")).toHaveCount(1)
  await proposal.getByRole("button", { name: "Voir" }).click()
  await expect(page.getByRole("dialog", { name: title })).toBeVisible()
  await signIn(page, "yanis", "fr", route)
  await expect(
    page.getByRole("heading", { name: "Ordres du jour" })
  ).toBeVisible()
  await expect(proposal).toHaveCount(0)
})

test("audit : contrôle direct pour les cinq rôles et les deux qualités de membre", async ({
  page,
}) => {
  for (const account of [
    "president",
    "secretaire",
    "archives",
    "membre",
    "sara",
  ]) {
    await signIn(page, account, "fr", "/audit")
    await expect(page.getByText("Accès non autorisé")).toBeVisible()
    await expect(page.locator('a[href="/fr/audit"]')).toHaveCount(0)
  }
  await signIn(page, "admin", "ar", "/audit")
  await expect(page.getByRole("heading", { name: "سجل التدقيق" })).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
  await expect(
    page.getByRole("cell", { name: "Camille Exemple" })
  ).toBeVisible()
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  )
  expect(overflow).toBeLessThanOrEqual(2)
  await signIn(page, "admin", "en", "/audit")
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible()
  await expect(
    page.getByRole("columnheader", { name: "Date and time" })
  ).toBeVisible()
})

test("annulation avec confirmation, audit et persistance", async ({ page }) => {
  await page.goto("/fr/meetings?meeting=r2")
  const meeting = page.getByRole("dialog")
  await expect(meeting).toBeVisible()
  page.once("dialog", (confirmation) => confirmation.dismiss())
  await meeting.getByRole("button", { name: "Annuler la réunion" }).click()
  await expect(
    meeting.getByRole("button", { name: "Annuler la réunion" })
  ).toBeVisible()
  page.once("dialog", (confirmation) => confirmation.accept())
  await meeting
    .getByRole("button", { name: "Envoyer les convocations" })
    .click()
  await expect(
    meeting.getByRole("button", { name: "Renvoyer les convocations" })
  ).toBeVisible()
  page.once("dialog", (confirmation) => confirmation.accept())
  await meeting.getByRole("button", { name: "Annuler la réunion" }).click()
  await expect(meeting.getByText("La réunion est annulée.")).toBeVisible()
  await expect(
    meeting.getByRole("button", { name: "Renvoyer les convocations" })
  ).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole("dialog").getByText("Annulée", { exact: true })
  ).toBeVisible()
  await signIn(page, "sara", "fr", "/notifications")
  await expect(page.getByText("Réunion annulée", { exact: true })).toBeVisible()
  await signIn(page, "admin", "fr", "/audit")
  await expect(
    page.getByRole("heading", { name: "Journal d’audit" })
  ).toBeVisible()
  await page.locator("#audit-query").fill("r2")
  await expect(
    page.getByRole("row").filter({ hasText: "Annuler" })
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole("row").filter({ hasText: "Annuler" })
  ).toBeVisible()
})
