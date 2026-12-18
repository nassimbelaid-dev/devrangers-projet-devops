import assert from "node:assert/strict"
import test from "node:test"

import { ApiError } from "../src/lib/api/client"
import {
  addDocumentVersion,
  approveDocument,
  createDocument,
  getDocument,
  listDocuments,
  updateDocument,
} from "../src/lib/api/documents"
import { addAgendaAttachment, getFileContent } from "../src/lib/api/files"

test("conserve la session et le multipart pour la bibliothèque et les pièces jointes", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [], page: { number: 1, size: 25, total: 0 } })
  )
  const file = new File(["recette"], "note.txt", { type: "text/plain" })
  await listDocuments({ excludeArchived: true, q: "séance" })
  await getDocument("document-id")
  await createDocument({ title: "Note" })
  await createDocument(
    { title: "Note", meetingId: null },
    file,
    "Version initiale"
  )
  await updateDocument("document-id", { meetingId: null })
  await addDocumentVersion("document-id", file, "version 2")
  await approveDocument("document-id")
  await addAgendaAttachment("proposal-id", file)

  const calls = fetchMock.mock.calls.map(
    (call) => call.arguments as unknown as [string, RequestInit]
  )
  assert.deepEqual(
    calls.map(([url, init]) => [url, init.method ?? "GET"]),
    [
      ["/api/v1/documents?excludeArchived=true&q=s%C3%A9ance", "GET"],
      ["/api/v1/documents/document-id", "GET"],
      ["/api/v1/documents", "POST"],
      ["/api/v1/documents", "POST"],
      ["/api/v1/documents/document-id", "PATCH"],
      ["/api/v1/documents/document-id/versions", "POST"],
      ["/api/v1/documents/document-id/approve", "POST"],
      ["/api/v1/agenda-proposals/proposal-id/attachments", "POST"],
    ]
  )
  assert.ok(calls.every(([, init]) => init.credentials === "same-origin"))
  assert.deepEqual(JSON.parse(calls[4][1].body as string), { meetingId: null })
  const initialVersion = calls[3][1].body as FormData
  assert.ok(initialVersion instanceof FormData)
  assert.equal(initialVersion.get("note"), "Version initiale")
  assert.equal(initialVersion.has("meetingId"), false)
  assert.equal(await (initialVersion.get("file") as File).text(), "recette")
  for (const index of [3, 5, 7]) {
    assert.equal(
      new Headers(calls[index][1].headers).has("Content-Type"),
      false
    )
  }
})

test("télécharge les octets et propage une erreur du stockage privé", async (t) => {
  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(url, "/api/v1/files/file-id/content")
      assert.equal(options.credentials, "same-origin")
      return new Response("contenu privé", {
        headers: { "Content-Type": "text/plain" },
      })
    }
  )
  assert.equal(await (await getFileContent("file-id")).text(), "contenu privé")
  fetchMock.mock.mockImplementationOnce(async () =>
    Response.json(
      {
        error: {
          code: "FILE_STORAGE_UNAVAILABLE",
          message: "Volume indisponible",
        },
      },
      { status: 503 }
    )
  )
  await assert.rejects(
    getFileContent("file-id"),
    (error) =>
      error instanceof ApiError &&
      error.status === 503 &&
      error.code === "FILE_STORAGE_UNAVAILABLE"
  )
})
