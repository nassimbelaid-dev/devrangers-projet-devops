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

test("décisions : création en séance, vote, issue publiée et relecture par le secrétaire", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const origin = new URL(page.url()).origin
  const json = { Origin: origin }
  const token = randomUUID().slice(0, 8)
  const title = `Décision QA ${token}`
  const seats = await page.request.get("/api/v1/seats?asOf=2027-02-15")
  expect(seats.ok()).toBeTruthy()
  const { data } = await seats.json()
  const members = data
    .filter((seat: { label: string }) =>
      ["Siège 01", "Siège 02"].includes(seat.label)
    )
    .map((seat: { titular: { memberId: string } }) => seat.titular.memberId)
  expect(members).toHaveLength(2)
  const meetingRes = await page.request.post("/api/v1/meetings", {
    headers: json,
    data: {
      title: `Séance Décisions QA ${token}`,
      meetingDate: "2027-02-15",
      startTime: "09:00",
      endTime: "11:00",
      location: "Salle QA",
      memberIds: members,
    },
  })
  expect(meetingRes.status()).toBe(201)
  const { data: meeting } = await meetingRes.json()
  const agendaRes = await page.request.post(
    `/api/v1/meetings/${meeting.id}/agenda-proposals`,
    { headers: json, data: { title: "Point officiel QA" } }
  )
  expect(agendaRes.status()).toBe(201)
  const { data: agenda } = await agendaRes.json()
  await signIn(page, "president", "fr", `/meetings?meeting=${meeting.id}`)
  const write = (url: string, data?: object) =>
    page.request.post(url, { headers: json, data })
  expect(
    (
      await write(`/api/v1/agenda-proposals/${agenda.id}/review`, {
        decision: "APPROVED",
      })
    ).ok()
  ).toBeTruthy()
  expect(
    (await write(`/api/v1/meetings/${meeting.id}/start`)).ok()
  ).toBeTruthy()
  expect(
    (
      await page.request.patch(`/api/v1/meetings/${meeting.id}/attendance`, {
        headers: json,
        data: {
          entries: meeting.participants.map((participant: { id: string }) => ({
            participantId: participant.id,
            attendance: true,
          })),
        },
      })
    ).ok()
  ).toBeTruthy()
  await page.reload()
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Nouvelle décision" })
    .click()
  const form = page.getByRole("dialog", { name: "Nouvelle décision" })
  await form.locator("#decision-title").fill(title)
  await form.locator("#decision-description").fill("Délibération de recette")
  await form.locator("#decision-agenda").click()
  await page.getByRole("option", { name: "Point officiel QA" }).click()
  const creation = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/meetings/${meeting.id}/decisions`) &&
      response.request().method() === "POST"
  )
  await form.getByRole("button", { name: "Créer la décision" }).click()
  const response = await creation
  expect(response.status()).toBe(201)
  const { data: decision } = await response.json()
  expect(decision).toMatchObject({
    status: "PENDING",
    agendaProposalId: agenda.id,
    decisionDate: "2027-02-15",
  })
  const detail = page.getByRole("dialog", { name: new RegExp(title) })
  await expect(detail.getByText("En attente", { exact: true })).toBeVisible()
  await detail.getByLabel("Seuil de quorum (%)").fill("1")
  await detail.getByRole("button", { name: "Ouvrir le scrutin" }).click()
  await detail.getByRole("button", { name: "Pour", exact: true }).click()
  await expect(
    detail.getByRole("button", { name: "Pour", exact: true })
  ).toHaveAttribute("aria-pressed", "true")
  page.once("dialog", (confirmation) => confirmation.accept())
  await detail.getByRole("button", { name: "Clôturer le scrutin" }).click()
  await expect(
    detail.getByText("Adoptée", { exact: true }).first()
  ).toBeVisible()
  const persisted = await page.request.get(`/api/v1/decisions/${decision.id}`)
  expect((await persisted.json()).data).toMatchObject({
    status: "ADOPTED",
    finalSource: "BALLOT",
  })
  await signIn(page, "secretaire", "fr", "/notifications")
  const notice = page
    .locator("article")
    .filter({ hasText: `Décision adoptée : ${decision.reference}` })
  await notice.getByRole("link", { name: "Voir la décision" }).click()
  await expect(
    detail.getByText("Adoptée", { exact: true }).first()
  ).toBeVisible()
  await expect(
    detail.getByRole("button", { name: "Clôturer le scrutin" })
  ).toHaveCount(0)
  await page.reload()
  await expect(
    detail.getByText("Délibération de recette", { exact: true })
  ).toBeVisible()

  await detail
    .getByRole("link", { name: "Voir dans Votes et résultats" })
    .click()
  await expect(page).toHaveURL(/\/fr\/votes\?ballot=[0-9a-f-]+$/)
  await expect(
    detail.getByText("Adoptée", { exact: true }).first()
  ).toBeVisible()
  await detail.getByRole("button", { name: "Fermer", exact: true }).click()
  await page
    .getByRole("textbox", { name: "Rechercher" })
    .fill(decision.reference)
  await expect(
    page.getByRole("heading", { name: title, exact: true })
  ).toBeVisible()
})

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
  await page.goto(`/${lang}/notifications`)
  await page.getByRole("button", { name: "Créer une notification" }).click()
  await page.getByRole("button", { name: "Ajouter l'exemple" }).click()
  const bell = page
    .locator('button[aria-label^="Notifications,"]:visible')
    .first()
  await expect(bell).toBeVisible()
  await expect(bell).toHaveAttribute(
    "aria-label",
    /Notifications, [1-9]\d* non lue/
  )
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
  await expect(page).toHaveURL(/meeting=[0-9a-f-]{36}$/)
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
  await expect(
    page.getByRole("alert").filter({ hasText: "Ressource introuvable." })
  ).toBeVisible()
})

test("agenda : le menu, la recherche, le rejet et l’avis utilisent PostgreSQL", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const origin = new URL(page.url()).origin
  const token = randomUUID().slice(0, 8)
  const meetingTitle = `Agenda QA ${token}`
  const pointTitle = `Sujet QA ${token}`
  const created = await page.request.post("/api/v1/meetings", {
    headers: { Origin: origin },
    data: {
      title: meetingTitle,
      meetingDate: "2027-02-11",
      startTime: "09:00",
      endTime: "10:00",
      location: "Salle QA",
    },
  })
  expect(created.status()).toBe(201)
  const { data: meeting } = await created.json()

  await page.goto("/fr/agenda")
  await page.getByRole("combobox", { name: "Réunion" }).click()
  await page.getByRole("option", { name: new RegExp(meetingTitle) }).click()
  await expect(page).toHaveURL(new RegExp(`meeting=${meeting.id}`))
  await page.getByRole("button", { name: "Proposer un point" }).click()
  await page.locator("#meeting-agenda-title").fill(pointTitle)
  await page
    .locator("#meeting-agenda-description")
    .fill("Texte initial de recette")
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer" })
    .click()
  const row = page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: pointTitle }) })
  await expect(row).toBeVisible()
  await expect(row.getByRole("button", { name: "Valider" })).toHaveCount(0)
  await page
    .getByRole("textbox", { name: "Rechercher un point" })
    .fill("Texte initial de recette")
  await expect(row).toBeVisible()
  await page
    .getByRole("textbox", { name: "Rechercher un point" })
    .fill("aucun-sujet-qa")
  await expect(row).toHaveCount(0)

  await signIn(page, "president", "fr", `/agenda?meeting=${meeting.id}`)
  await expect(row.getByRole("button", { name: "Modifier" })).toHaveCount(0)
  await row.getByRole("button", { name: "Rejeter" }).click()
  const editor = page.getByRole("dialog")
  await editor.locator("#agenda-rejection-note").fill("   ")
  await editor.getByRole("button", { name: "Confirmer le rejet" }).click()
  await expect(editor.getByRole("alert")).toContainText("Indiquez un motif")
  await editor.locator("#agenda-rejection-note").fill("À compléter avant revue")
  await editor.getByRole("button", { name: "Confirmer le rejet" }).click()
  await expect(editor).toHaveCount(0)

  await signIn(page, "secretaire", "fr", "/notifications")
  const notice = page
    .locator("article")
    .filter({ hasText: `Proposition rejetée : ${pointTitle}` })
  await notice.getByRole("link", { name: "Voir la proposition" }).click()
  const details = page.getByRole("dialog", { name: pointTitle })
  await expect(
    details.getByText("À compléter avant revue", { exact: true })
  ).toBeVisible()
  await page.reload()
  await expect(
    details.getByText("À compléter avant revue", { exact: true })
  ).toBeVisible()
  await details.getByRole("button", { name: "Close", exact: true }).click()
  await page.getByRole("tab", { name: /^Rejetés/ }).click()
  await row.getByRole("button", { name: "Modifier" }).click()
  await editor.locator("#meeting-agenda-title").fill(`${pointTitle} corrigé`)
  await editor.getByRole("button", { name: "Enregistrer" }).click()
  await expect(
    page.getByRole("heading", { name: `${pointTitle} corrigé` })
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Resoumettre" })).toHaveCount(0)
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

test("annulation avec confirmation, convocation et persistance", async ({
  page,
}) => {
  const origin = new URL(page.url()).origin
  const seatsResponse = await page.request.get("/api/v1/seats?asOf=2027-01-15")
  expect(seatsResponse.ok()).toBeTruthy()
  const { data: seats } = await seatsResponse.json()
  const seat = seats.find(
    (item: { label: string }) => item.label === "Siège 03"
  )
  const title = `Annulation QA ${randomUUID().slice(0, 8)}`
  const created = await page.request.post("/api/v1/meetings", {
    headers: { Origin: origin },
    data: {
      title,
      meetingDate: "2027-01-15",
      startTime: "14:00",
      endTime: "15:00",
      location: "Salle QA",
      memberIds: [seat.substitute.memberId],
    },
  })
  expect(created.status()).toBe(201)
  const { data: entity } = await created.json()
  await page.goto(`/fr/meetings?meeting=${entity.id}`)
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
    meeting
      .getByRole("tabpanel", { name: "Informations" })
      .getByText("Annulée", { exact: true })
  ).toBeVisible()
  await signIn(page, "sara", "fr", "/notifications")
  await expect(
    page.getByText(`Réunion annulée : ${title}`, { exact: true })
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByText(`Réunion annulée : ${title}`, { exact: true })
  ).toBeVisible()
})

test("réunions : planification, agenda réel, représentation et clôture", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const title = `Cycle réunion QA ${randomUUID().slice(0, 8)}`
  await page.goto("/fr/meetings")
  await page.getByRole("button", { name: "Nouvelle réunion" }).click()
  await page.locator("#meeting-title").fill(title)
  await page.locator("#meeting-date").fill("2027-02-10")
  await page.locator("#meeting-location").fill("Salle QA")
  await page.getByRole("tab", { name: /Participants/ }).click()
  await page.getByRole("checkbox", { name: /Nadia Bouzid/ }).check()
  await page.getByRole("checkbox", { name: /Sara Bensaïd/ }).check()
  const create = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/meetings") &&
      response.request().method() === "POST"
  )
  await page.getByRole("button", { name: "Créer la réunion" }).click()
  const created = await create
  expect(created.status()).toBe(201)
  const { data: meeting } = await created.json()
  const route = `/meetings?meeting=${meeting.id}`
  const agendaRoute = `/agenda?meeting=${meeting.id}`
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible()
  await dialog
    .getByRole("button", { name: "Fermer", exact: true })
    .last()
    .click()
  await page
    .getByRole("textbox", { name: "Rechercher une réunion" })
    .fill(title)
  const row = page.getByRole("row").filter({ hasText: title })
  await expect(row.getByText("Planifiée", { exact: true })).toBeVisible()
  await row.getByRole("button", { name: `Voir ${title}` }).click()
  await dialog.getByRole("tab", { name: /Ordre du jour/ }).click()
  await dialog.getByRole("link", { name: "Ouvrir l’ordre du jour" }).click()
  await page.getByRole("button", { name: "Proposer un point" }).click()
  await page.locator("#meeting-agenda-title").fill("Proposition QA")
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer" })
    .click()
  await expect(
    page.getByRole("heading", { name: "Proposition QA", exact: true })
  ).toBeVisible()
  await signIn(page, "sara", "fr", agendaRoute)
  await expect(
    page.getByRole("heading", { name: "Proposition QA", exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Valider", exact: true })
  ).toHaveCount(0)
  await signIn(page, "president", "fr", route)
  page.once("dialog", (confirmation) => confirmation.accept())
  await dialog.getByRole("button", { name: "Démarrer la réunion" }).click()
  await expect(dialog.getByRole("alert")).toContainText(
    "point d'ordre du jour approuvé"
  )
  await page.goto(`/fr${agendaRoute}`)
  await page.getByRole("button", { name: "Valider", exact: true }).click()
  await expect(
    page.getByText("1. Proposition QA", { exact: true })
  ).toBeVisible()
  await page.goto(`/fr${route}`)
  page.once("dialog", (confirmation) => confirmation.accept())
  await dialog.getByRole("button", { name: "Démarrer la réunion" }).click()
  await expect(
    dialog.getByRole("button", { name: "Clôturer la réunion" })
  ).toBeVisible()
  await dialog.getByRole("tab", { name: /Participants/ }).click()
  await dialog.getByRole("button", { name: "Marquer tous présents" }).click()
  const titular = dialog
    .locator("div.rounded-lg.border.p-3")
    .filter({ hasText: "Nadia Bouzid" })
  const alternate = dialog
    .locator("div.rounded-lg.border.p-3")
    .filter({ hasText: "Sara Bensaïd" })
  await expect(titular.getByText("Représente le siège")).toBeVisible()
  await expect(alternate.getByText("Représente le siège")).toHaveCount(0)
  await titular.getByRole("button", { name: "Absent", exact: true }).click()
  await expect(alternate.getByText("Représente le siège")).toBeVisible()
  page.once("dialog", (confirmation) => confirmation.accept())
  await dialog.getByRole("button", { name: "Clôturer la réunion" }).click()
  await expect(dialog.locator('[aria-current="step"]')).toContainText(
    "Clôturée"
  )
  await expect(
    dialog.getByRole("button", { name: "Marquer tous présents" })
  ).toHaveCount(0)
  await page.reload()
  await expect(dialog.locator('[aria-current="step"]')).toContainText(
    "Clôturée"
  )
})
