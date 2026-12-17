import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"

import { expect, test } from "@playwright/test"

import type { Page } from "@playwright/test"

async function signIn(page: Page, account: string, route = "/fr/documents") {
  const password = process.env.SEED_DEMO_PASSWORD
  if (!password) throw new Error("Configurez SEED_DEMO_PASSWORD.")
  await page.goto(`/fr/sign-in?next=${encodeURIComponent(route)}`)
  await page.locator("#email").fill(`${account}@comite.test`)
  await page.locator("#password").fill(password)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(new RegExp(`${route.split("?")[0]}(?:\\?|$)`))
}

test("documents réels · dépôt, validation, versions et visibilité", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, "secretaire")
  const title = `Document QA ${randomUUID()}`
  const content = "Compte rendu de recette.\n"
  await page.getByRole("button", { name: "Ajouter un document" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.locator("#document-title").fill(title)
  await dialog.locator("#document-file").setInputFiles({
    name: "refus.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(content),
  })
  await dialog.getByRole("button", { name: "Ajouter le document" }).click()
  await expect(dialog.getByRole("alert")).toContainText(
    "Format de fichier non autorisé"
  )
  await dialog.locator("#document-file").setInputFiles({
    name: "recette.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(content),
  })
  const creation = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/documents") &&
      response.request().method() === "POST"
  )
  await dialog.getByRole("button", { name: "Ajouter le document" }).click()
  const created = await creation
  expect(created.status()).toBe(201)
  const { data: document } = await created.json()
  const fileId = document.versions[0].file.id
  const row = page.getByRole("row").filter({ hasText: title })
  await expect(row).toContainText("v1")
  await row.getByRole("button", { name: "Consulter" }).click()
  await dialog.getByRole("button", { name: "Valider le document" }).click()
  await expect(dialog.getByText("Validé", { exact: true })).toBeVisible()
  await dialog.getByRole("button", { name: "Ajouter une version" }).click()
  await dialog.locator("#version-file").setInputFiles({
    name: "revision.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Version revue.\n"),
  })
  await dialog.getByRole("button", { name: "Enregistrer la version" }).click()
  await expect(dialog.getByText("Version 2 · revision.txt")).toBeVisible()

  await page.reload()
  await expect(row).toContainText("v2")
  await row.getByRole("button", { name: "Consulter" }).click()
  const downloading = page.waitForEvent("download")
  await dialog.getByRole("button", { name: "Télécharger recette.txt" }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe("recette.txt")
  expect(await readFile(await download.path(), "utf8")).toBe(content)
  await dialog
    .getByRole("button", { name: "Modifier les informations" })
    .click()
  await dialog.locator("#document-description").fill("Métadonnées révisées")
  await dialog.locator("#document-visibility").click()
  await page.getByRole("option", { name: "Archives", exact: true }).click()
  await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(row).toHaveCount(0)
  expect(
    (await page.request.get(`/api/v1/documents/${document.id}`)).status()
  ).toBe(404)
  expect(
    (await page.request.get(`/api/v1/files/${fileId}/content`)).status()
  ).toBe(404)

  const reader = await browser.newContext({ baseURL })
  try {
    const archive = await reader.newPage()
    expect(
      (await archive.request.get(`/api/v1/files/${fileId}/content`)).status()
    ).toBe(401)
    await signIn(archive, "archives")
    const archiveRow = archive.getByRole("row").filter({ hasText: title })
    await archiveRow.getByRole("button", { name: "Consulter" }).click()
    const detail = archive.getByRole("dialog")
    await expect(detail.getByText("Métadonnées révisées")).toBeVisible()
    await expect(
      detail.getByRole("button", { name: "Modifier les informations" })
    ).toHaveCount(0)
    const file = await archive.request.get(`/api/v1/files/${fileId}/content`)
    await expect(file).toBeOK()
    expect(await file.text()).toBe(content)
  } finally {
    await reader.close()
  }
})

test("fichiers réels · dépôt depuis une proposition persistée", async ({
  page,
}) => {
  await signIn(page, "membre", "/fr/agenda")
  const meetings = await page.request.get(
    "/api/v1/meetings?status=PLANNED&pageSize=100"
  )
  await expect(meetings).toBeOK()
  const { data } = await meetings.json()
  expect(data.length).toBeGreaterThan(0)
  const meetingId = data[0].id
  const proposal = await page.request.post(
    `/api/v1/meetings/${meetingId}/agenda-proposals`,
    {
      headers: { Origin: new URL(page.url()).origin },
      data: {
        title: `Annexe QA ${randomUUID()}`,
        description: "Point de recette.",
      },
    }
  )
  await expect(proposal).toBeOK()
  const { data: item } = await proposal.json()
  await page.goto(`/fr/agenda?meeting=${meetingId}&proposal=${item.id}`)
  const dialog = page.getByRole("dialog")
  await dialog.locator("#agenda-attachment").setInputFiles({
    name: "annexe.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Annexe de séance.\n"),
  })
  await dialog.getByRole("button", { name: "Déposer le fichier" }).click()
  await expect(
    dialog.getByRole("button", { name: "Télécharger annexe.txt" })
  ).toBeVisible()
  await page.reload()
  const downloading = page.waitForEvent("download")
  await dialog.getByRole("button", { name: "Télécharger annexe.txt" }).click()
  expect(await readFile(await (await downloading).path(), "utf8")).toBe(
    "Annexe de séance.\n"
  )
})
