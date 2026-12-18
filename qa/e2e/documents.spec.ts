import { randomUUID } from "node:crypto"

import { expect, test } from "@playwright/test"

test("bibliothèque : création, versionnement, téléchargement et validation réels", async ({
  page,
}) => {
  const password = process.env.SEED_DEMO_PASSWORD
  if (!password)
    throw new Error("Configurez SEED_DEMO_PASSWORD pour la base de test.")
  const origin = test.info().project.use.baseURL
  if (!origin) throw new Error("Configurez l’URL de la recette Documents.")
  const session = await page.request.post("/api/v1/auth/sign-in", {
    headers: { Origin: new URL(origin).origin },
    data: { email: "secretaire@comite.test", password },
  })
  await expect(session).toBeOK()
  await page.goto("/fr/documents")
  await expect(page).toHaveURL(/\/fr\/documents$/)

  const title = `Recette document ${randomUUID()}`
  const contents = Buffer.from("Compte rendu de recette\n", "utf8")
  await page.getByRole("button", { name: "Ajouter un document" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.locator("#document-title").fill(title)
  await dialog.locator("#document-file").setInputFiles({
    name: "recette.txt",
    mimeType: "text/plain",
    buffer: contents,
  })
  await dialog.getByRole("button", { name: "Ajouter le document" }).click()

  await expect(dialog.getByRole("heading", { name: title })).toBeVisible()
  await expect(dialog.getByText("Version 1 · recette.txt")).toBeVisible()
  const started = page.waitForEvent("download")
  await dialog.getByRole("button", { name: "Télécharger recette.txt" }).click()
  const download = await started
  expect(download.suggestedFilename()).toBe("recette.txt")
  const chunks = []
  for await (const chunk of await download.createReadStream())
    chunks.push(chunk)
  expect(Buffer.concat(chunks)).toEqual(contents)

  await dialog
    .getByRole("button", { name: "Modifier les informations" })
    .click()
  await dialog.locator("#document-description").fill("Métadonnées modifiées")
  await dialog.getByRole("button", { name: "Enregistrer" }).click()
  await expect(dialog.getByText("Métadonnées modifiées")).toBeVisible()

  await dialog.getByRole("button", { name: "Ajouter une version" }).click()
  await dialog.locator("#version-file").setInputFiles({
    name: "version-2.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Version suivante"),
  })
  await dialog.getByRole("button", { name: "Enregistrer la version" }).click()
  await expect(dialog.getByText("Version 2 · version-2.txt")).toBeVisible()
  await dialog.getByRole("button", { name: "Valider le document" }).click()
  await expect(dialog.getByText("Validé", { exact: true })).toBeVisible()
  await expect(
    dialog.getByRole("button", { name: "Archiver", exact: true })
  ).toHaveCount(0)

  await page.reload()
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible()
  await expect(dialog.getByText("Version 2 · version-2.txt")).toBeVisible()
  await expect(dialog.getByText("Validé", { exact: true })).toBeVisible()
})
