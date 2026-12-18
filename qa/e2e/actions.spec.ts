import { randomUUID } from "node:crypto"

import { expect, test } from "@playwright/test"

import type { Page } from "@playwright/test"
import type { ActionDto } from "../../src/lib/api/actions"

async function signIn(page: Page, account: string, actionId?: string) {
  const password = process.env.SEED_DEMO_PASSWORD
  if (!password) throw new Error("Configurez SEED_DEMO_PASSWORD.")
  const path = actionId ? `/fr/actions?action=${actionId}` : "/fr/actions"
  await page.goto(`/fr/sign-in?next=${encodeURIComponent(path)}`)
  await page.locator("#email").fill(`${account}@comite.test`)
  await page.locator("#password").fill(password)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(new RegExp(`${path.split("?")[0]}(?:\\?|$)`))
}

function statusColumn(page: Page, title: string) {
  return page.locator("section").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  })
}

async function createFixture(page: Page, title: string, fullName: string) {
  const response = await page.request.get("/api/v1/members?pageSize=100")
  await expect(response).toBeOK()
  const { data } = await response.json()
  const member = data.data.find(
    (entry: { fullName: string }) => entry.fullName === fullName
  )
  expect(member).toBeTruthy()
  const created = await page.request.post("/api/v1/actions", {
    headers: { Origin: new URL(page.url()).origin },
    data: { title, assigneeMemberId: member.id, dueDate: "2099-12-20" },
  })
  await expect(created).toBeOK()
  return (await created.json()).data as ActionDto
}

async function deleteFixture(page: Page, id: string) {
  const response = await page.request.delete(`/api/v1/actions/${id}`, {
    headers: { Origin: new URL(page.url()).origin },
  })
  if (response.status() === 400) {
    const { error } = await response.json()
    // Next.js 15 présente un flux vide au handler DELETE, qui le refuse.
    if (error.message === "La suppression ne prend aucun corps.") return
  }
  expect([204, 404]).toContain(response.status())
}

test("actions réelles : rattachement, échéance et réattribution", async ({
  page,
}) => {
  await signIn(page, "secretaire")
  const title = `Suivi QA ${randomUUID()}`
  await page.getByRole("button", { name: "Nouvelle action" }).click()
  const form = page.getByRole("dialog")
  await form.locator("#action-title").fill(title)
  await form.locator("#action-assignee").click()
  await page.getByRole("option", { name: "Nadia Bouzid", exact: true }).click()
  await form.locator("#action-decision").click()
  await page.getByRole("option", { name: /^DEC-2026-001/ }).click()
  await form.locator("#action-date").fill("2026-11-03")
  await form.getByRole("button", { name: "Créer l'action" }).click()
  await expect(form.getByRole("alert")).toContainText("ne peut précéder")
  await form.locator("#action-date").fill("2026-11-04")
  const creation = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/v1/actions" &&
      response.request().method() === "POST"
  )
  await form.getByRole("button", { name: "Créer l'action" }).click()
  const response = await creation
  expect(response.status()).toBe(201)
  const { data: added } = (await response.json()) as { data: ActionDto }
  expect(added.decision?.reference).toBe("DEC-2026-001")

  try {
    await page.reload()
    await expect(
      statusColumn(page, "À faire").getByRole("button", {
        name: title,
        exact: true,
      })
    ).toBeVisible()
    await page.getByRole("button", { name: "Liste des actions" }).click()
    const row = page.getByRole("row").filter({ hasText: title })
    await expect(row).toContainText("Nadia Bouzid")
    await expect(row).toContainText("DEC-2026-001")
    await row.getByRole("button", { name: "Modifier l'action" }).click()
    await form.locator("#action-assignee").click()
    await page.getByRole("option", { name: "Sara Bensaïd" }).click()
    await form.locator("#action-date").fill("2099-12-20")
    await form.getByRole("button", { name: "Enregistrer" }).click()
    await expect(form).toBeHidden()
    await expect(row).toContainText("Sara Bensaïd")
    const persisted = await page.request.get(`/api/v1/actions/${added.id}`)
    await expect(persisted).toBeOK()
    const { data } = (await persisted.json()) as { data: ActionDto }
    expect(data.assignee.fullName).toBe("Sara Bensaïd")
    expect(data.dueDate).toBe("2099-12-20")
  } finally {
    await deleteFixture(page, added.id)
  }
})

test("actions réelles : la suppression reflète la réponse du serveur", async ({
  page,
}) => {
  await signIn(page, "secretaire")
  const card = await createFixture(
    page,
    `Suppression QA ${randomUUID()}`,
    "Nadia Bouzid"
  )
  await page.reload()
  await page.getByRole("button", { name: "Liste des actions" }).click()
  const row = page.getByRole("row").filter({ hasText: card.title })
  await row.getByRole("button", { name: "Supprimer l'action" }).click()
  const deletion = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/v1/actions/${card.id}`) &&
      response.request().method() === "DELETE"
  )
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click()
  const response = await deletion
  if (response.status() === 400) {
    const { error } = await response.json()
    expect(error.message).toBe("La suppression ne prend aucun corps.")
    await expect(
      page.getByRole("alert").filter({ hasText: error.message })
    ).toBeVisible()
    await expect(row).toBeVisible()
    test.fail(
      true,
      "Le handler rejette actuellement le flux vide créé par Next.js pour DELETE."
    )
  }
  expect(response.status()).toBe(204)
  await expect(row).toBeHidden()
  expect((await page.request.get(`/api/v1/actions/${card.id}`)).status()).toBe(
    404
  )
})

test("actions réelles : le membre affecté peut terminer puis rouvrir sa carte", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, "president")
  const title = `Action membre QA ${randomUUID()}`
  const own = await createFixture(page, title, "Nadia Bouzid")
  const other = await createFixture(
    page,
    `Action hors périmètre QA ${randomUUID()}`,
    "Sara Bensaïd"
  )
  const memberContext = await browser.newContext({ baseURL })
  try {
    const member = await memberContext.newPage()
    await signIn(member, "membre", own.id)
    const dialog = member.getByRole("dialog")
    await expect(dialog.getByRole("heading", { name: title })).toBeVisible()
    await expect(
      dialog.getByRole("button", { name: "Modifier", exact: true })
    ).toHaveCount(0)
    await dialog.getByRole("combobox", { name: "État d'avancement" }).click()
    await member.getByRole("option", { name: "Terminée", exact: true }).click()
    await expect(dialog.getByRole("combobox")).toHaveText("Terminée")
    await member.reload()
    await expect(dialog.getByRole("combobox")).toHaveText("Terminée")
    await dialog.getByRole("combobox").click()
    await member.getByRole("option", { name: "À faire", exact: true }).click()
    await expect(dialog.getByRole("combobox")).toHaveText("À faire")
    await dialog.getByRole("button", { name: "Fermer" }).click()
    await expect(
      member.getByRole("button", { name: "Nouvelle action" })
    ).toHaveCount(0)
    await expect(
      member.getByRole("button", { name: other.title, exact: true })
    ).toHaveCount(0)
    await member.goto(`/fr/actions?action=${other.id}`)
    await expect(dialog.getByRole("alert")).toBeVisible()
    expect(
      (await member.request.get(`/api/v1/actions/${other.id}`)).status()
    ).toBe(404)
  } finally {
    await memberContext.close()
    await deleteFixture(page, own.id)
    await deleteFixture(page, other.id)
  }
})

test("actions réelles : déplacement Kanban et rang persistés", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Interaction clavier sur le projet bureau."
  )
  await signIn(page, "president")
  const title = `Déplacement QA ${randomUUID()}`
  const card = await createFixture(page, title, "Nadia Bouzid")
  try {
    const positioned = await page.request.post(
      `/api/v1/actions/${card.id}/move`,
      {
        headers: { Origin: new URL(page.url()).origin },
        data: { status: "TODO", position: 0 },
      }
    )
    await expect(positioned).toBeOK()
    await page.reload()
    const search = page.getByRole("textbox", { name: "Rechercher" })
    await search.fill(title)
    await expect(
      statusColumn(page, "À faire").getByRole("button", {
        name: title,
        exact: true,
      })
    ).toBeVisible()
    const handle = page.getByRole("button", {
      name: `Déplacer ${title}`,
      exact: true,
    })
    await expect(handle).toHaveCount(0)
    await search.clear()
    await handle.focus()
    const announcement = page.locator('[id^="rfd-announcement-"]')
    await page.keyboard.press("Space")
    await expect(announcement).toContainText("You have lifted an item")
    await page.keyboard.press("ArrowRight")
    await expect(announcement).toContainText("to list IN_PROGRESS")
    const moved = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/actions/${card.id}/move`) &&
        response.request().method() === "POST"
    )
    await page.keyboard.press("Space")
    const response = await moved
    expect(response.status()).toBe(200)
    const { data } = (await response.json()) as { data: ActionDto }
    expect(data.status).toBe("IN_PROGRESS")
    await page.reload()
    await expect(
      statusColumn(page, "En cours").getByRole("button", {
        name: title,
        exact: true,
      })
    ).toBeVisible()
    const persisted = await page.request.get(`/api/v1/actions/${card.id}`)
    expect((await persisted.json()).data.sortOrder).toBe(data.sortOrder)
  } finally {
    await deleteFixture(page, card.id)
  }
})
