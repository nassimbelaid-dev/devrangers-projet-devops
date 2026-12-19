import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { mkdtemp, readdir, rmdir, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, it } from "node:test"

import type { TestRun } from "../../tests/database/environment"

import {
  provision,
  runPnpm,
  withConnection,
} from "../../tests/database/environment"

const ORIGIN = "http://localhost:3000"
const DOCUMENTS = "/api/v1/documents"
const USERS = [
  "secretaire",
  "president",
  "admin",
  "archives",
  "membre",
  "yanis",
] as const
type User = (typeof USERS)[number]
type FileDto = {
  id: string
  originalName: string
  mimeType: string
  sizeBytes: number
}
type Version = {
  id: string
  number: number
  file: FileDto | null
  isHistorical: boolean
  authorName: string | null
  note: string
}
type Document = {
  id: string
  title: string
  reference: string
  status: string
  visibility: string
  versions: Version[]
}

let run: TestRun
let backend: Awaited<ReturnType<typeof loadBackend>>
let storage: string
const cookies = new Map<User, string>()
const members = new Map<User, string>()

async function loadBackend() {
  const [
    docs,
    detail,
    approve,
    versions,
    files,
    attachments,
    agenda,
    auth,
    { prisma },
    env,
  ] = await Promise.all([
    import("@/app/api/v1/documents/route"),
    import("@/app/api/v1/documents/[id]/route"),
    import("@/app/api/v1/documents/[id]/approve/route"),
    import("@/app/api/v1/documents/[id]/versions/route"),
    import("@/app/api/v1/files/[id]/content/route"),
    import("@/app/api/v1/agenda-proposals/[id]/attachments/route"),
    import("@/app/api/v1/agenda-proposals/[id]/route"),
    import("@/app/api/v1/auth/sign-in/route"),
    import("@/lib/prisma"),
    import("@backend/config/env"),
  ])
  return {
    docs,
    detail,
    approve,
    versions,
    files,
    attachments,
    agenda,
    auth,
    db: prisma,
    env,
  }
}

function request(
  path: string,
  user?: User,
  method = "GET",
  body?: Record<string, unknown> | FormData,
  origin = ORIGIN
) {
  const headers = new Headers({ origin })
  if (user) headers.set("Cookie", cookies.get(user)!)
  const json = body !== undefined && !(body instanceof FormData)
  if (json) headers.set("Content-Type", "application/json")
  return new Request(ORIGIN + path, {
    method,
    headers,
    body: json ? JSON.stringify(body) : (body as FormData | undefined),
  })
}

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const documentPath = (id: string) => `${DOCUMENTS}/${id}`
const proposalPath = (id: string) => `/api/v1/agenda-proposals/${id}`
const filePath = (id: string) => `/api/v1/files/${id}/content`

function upload(
  name = "suivi.txt",
  content = new Blob(["Texte de suivi\n"], { type: "text/plain" }),
  fields: Record<string, string> = {}
) {
  const form = new FormData()
  form.set("file", content, name)
  for (const [key, value] of Object.entries(fields)) form.set(key, value)
  return form
}

function version(id: string, form = upload(), user: User = "secretaire") {
  return backend.versions.POST(
    request(`${documentPath(id)}/versions`, user, "POST", form),
    params(id)
  )
}

function getDocument(id: string, user: User) {
  return backend.detail.GET(request(documentPath(id), user), params(id))
}

function patch(
  id: string,
  fields: Record<string, unknown>,
  user: User = "secretaire"
) {
  return backend.detail.PATCH(
    request(documentPath(id), user, "PATCH", fields),
    params(id)
  )
}

function approve(id: string, user: User = "secretaire") {
  return backend.approve.POST(
    request(`${documentPath(id)}/approve`, user, "POST"),
    params(id)
  )
}

function download(id: string, user?: User) {
  return backend.files.GET(request(filePath(id), user), params(id))
}

function attach(id: string, user: User = "membre", form = upload()) {
  return backend.attachments.POST(
    request(`${proposalPath(id)}/attachments`, user, "POST", form),
    params(id)
  )
}

async function json<T>(response: Response, status = 200): Promise<T> {
  assert.equal(response.status, status, await response.clone().text())
  return response.json()
}

async function data<T>(response: Response, status = 200): Promise<T> {
  return (await json<{ data: T }>(response, status)).data
}

async function error(response: Response, status: number, code: string) {
  const result = await json<{ error: { code: string } }>(response, status)
  assert.equal(result.error.code, code)
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  assert.ok(response.headers.get("x-request-id"))
}

async function create(fields: Record<string, unknown> = {}) {
  return data<Document>(
    await backend.docs.POST(
      request(DOCUMENTS, "secretaire", "POST", {
        title: "Note de séance",
        type: "REPORT",
        visibility: "COMMITTEE",
        ...fields,
      })
    ),
    201
  )
}

async function meetingForMember() {
  const memberId = members.get("membre")!
  const mandate = await backend.db.mandate.findFirstOrThrow({
    where: { memberId },
  })
  return backend.db.meeting.create({
    data: {
      title: "Réunion documentaire",
      meetingDate: mandate.startDate,
      startTime: new Date("1970-01-01T09:00Z"),
      endTime: new Date("1970-01-01T10:00Z"),
      location: "Salle d’archives",
      participants: { create: { memberId, mandateId: mandate.id } },
    },
  })
}

before(async () => {
  run = await provision()
  runPnpm(run, "db:migrate:deploy")
  runPnpm(run, "db:seed")
  storage = await mkdtemp(join(tmpdir(), "comite-files-test-"))
  process.env.DATABASE_URL = run.url.href
  process.env.APP_ORIGIN = ORIGIN
  process.env.TRUST_PROXY = "false"
  process.env.FILE_STORAGE_DIR = storage
  backend = await loadBackend()
  for (const user of USERS) {
    const email = `${user}@comite.test`
    const response = await backend.auth.POST(
      request("/api/v1/auth/sign-in", undefined, "POST", {
        email,
        password: run.password,
      })
    )
    assert.equal(response.status, 200, `Connexion : ${user}`)
    cookies.set(user, response.headers.getSetCookie()[0].split(";")[0])
    const { memberId } = await backend.db.account.findUniqueOrThrow({
      where: { email },
      select: { memberId: true },
    })
    if (memberId) members.set(user, memberId)
  }
})

after(async () => {
  await backend?.db.$disconnect()
  if (storage) {
    for (const name of await readdir(storage)) await unlink(join(storage, name))
    await rmdir(storage)
  }
})

it("crée un brouillon sans version, édite les métadonnées et valide une seule fois", async () => {
  const meeting = await meetingForMember()
  const document = await create({ meetingId: meeting.id })
  assert.equal(document.status, "DRAFT")
  assert.match(document.reference, /^DOC-\d{4}-\d{3,}$/)
  assert.deepEqual(
    (await data<Document>(await getDocument(document.id, "secretaire")))
      .versions,
    []
  )
  assert.equal(
    (
      await data<Document>(
        await patch(document.id, {
          title: "Compte rendu",
          description: "Résumé",
          type: "MINUTES",
          meetingId: null,
        })
      )
    ).title,
    "Compte rendu"
  )
  const approveUrl = `${ORIGIN}${DOCUMENTS}/${document.id}/approve`
  const route = { params: Promise.resolve({ id: document.id }) }
  const headers = { origin: ORIGIN, cookie: cookies.get("secretaire")! }
  await error(
    await backend.approve.POST(
      new Request(approveUrl, { method: "POST", headers, body: "{}" }),
      route
    ),
    400,
    "VALIDATION_ERROR"
  )
  const emptyStream = new Request(approveUrl, {
    method: "POST",
    headers,
    body: "",
  })
  assert.ok(emptyStream.body)
  assert.equal(
    (await data<Document>(await backend.approve.POST(emptyStream, route)))
      .status,
    "APPROVED"
  )
  await error(await approve(document.id), 409, "DOCUMENT_STATE_CONFLICT")
  await error(
    await patch(document.id, { status: "DRAFT" }),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await patch(document.id, { meetingId: randomUUID() }),
    404,
    "NOT_FOUND"
  )
  await error(await patch(document.id, {}), 400, "VALIDATION_ERROR")
  assert.equal("DELETE" in backend.detail, false)
  const audit = await backend.db.auditEvent.findMany({
    where: { entityId: document.id },
  })
  assert.deepEqual(
    new Set(audit.map(({ operation }) => operation)),
    new Set(["DOCUMENT_CREATED", "DOCUMENT_UPDATED", "DOCUMENT_APPROVED"])
  )
})

it("restreint toutes les écritures et contrôle session, origine et état archivé", async () => {
  const document = await create()
  for (const user of ["president", "admin", "archives", "membre"] as const) {
    await error(
      await backend.docs.POST(
        request(DOCUMENTS, user, "POST", { title: "Non autorisé" })
      ),
      403,
      "FORBIDDEN"
    )
    await error(
      await patch(document.id, { title: "Non autorisé" }, user),
      403,
      "FORBIDDEN"
    )
    await error(await version(document.id, upload(), user), 403, "FORBIDDEN")
    await error(await approve(document.id, user), 403, "FORBIDDEN")
  }
  await error(
    await backend.docs.GET(request(DOCUMENTS)),
    401,
    "UNAUTHENTICATED"
  )
  await error(
    await backend.docs.POST(
      request(
        DOCUMENTS,
        "secretaire",
        "POST",
        upload(),
        "https://other.example"
      )
    ),
    403,
    "ORIGIN_FORBIDDEN"
  )
  const archived = await backend.db.document.create({
    data: {
      title: "Archive immuable",
      reference: "DOC-ARCH-TEST",
      status: "ARCHIVED",
      archivedAt: new Date(),
    },
  })
  await error(
    await patch(archived.id, { title: "Interdit" }),
    409,
    "DOCUMENT_STATE_CONFLICT"
  )
  await error(await approve(archived.id), 409, "DOCUMENT_STATE_CONFLICT")
  await error(await version(archived.id), 409, "DOCUMENT_STATE_CONFLICT")
})

it("applique la matrice à la recherche, au détail, aux versions et au téléchargement", async () => {
  for (const [visibility, allowed] of [
    ["COMMITTEE", USERS],
    ["PRESIDENCY", ["admin", "president", "secretaire", "archives"]],
    ["ARCHIVES", ["admin", "president", "archives"]],
  ] as const) {
    const title = `Matrice ${visibility}`
    const form = upload("rapport réunion.txt", undefined, {
      title,
      visibility,
      note: "Version initiale",
    })
    const mutation = await data<Document>(
      await backend.docs.POST(request(DOCUMENTS, "secretaire", "POST", form)),
      201
    )
    if (visibility === "ARCHIVES")
      assert.deepEqual(mutation, { id: mutation.id })
    else assert.equal(mutation.versions[0].number, 1)
    const direct = await data<Document>(
      await getDocument(mutation.id, "president")
    )
    const id = direct.versions[0].file!.id
    assert.equal(direct.versions[0].note, "Version initiale")
    assert.ok(direct.versions[0].authorName)
    assert.equal(direct.versions[0].isHistorical, false)
    assert.ok(!JSON.stringify(direct).includes("storageKey"))
    assert.ok(!JSON.stringify(direct).includes("checksum"))

    for (const user of USERS) {
      const query = `?q=${encodeURIComponent(title.toLowerCase())}&status=DRAFT&type=REPORT&pageSize=1`
      const result = await json<{ data: Document[]; page: { total: number } }>(
        await backend.docs.GET(request(DOCUMENTS + query, user))
      )
      const hasAccess = (allowed as readonly User[]).includes(user)
      assert.equal(result.page.total, hasAccess ? 1 : 0)
      assert.equal(result.data[0]?.id, hasAccess ? mutation.id : undefined)
      const read = await getDocument(mutation.id, user)
      const content = await download(id, user)
      if (hasAccess) {
        assert.equal((await data<Document>(read)).versions[0].file?.id, id)
        assert.equal(content.status, 200)
        assert.equal(content.headers.get("content-type"), "text/plain")
        assert.match(
          content.headers.get("content-disposition") ?? "",
          /^attachment;.*r%C3%A9union\.txt/
        )
        assert.equal(content.headers.get("cache-control"), "private, no-store")
        assert.equal(content.headers.get("x-content-type-options"), "nosniff")
        assert.ok(content.headers.get("x-request-id"))
        assert.equal(await content.text(), "Texte de suivi\n")
      } else {
        await error(read, 404, "NOT_FOUND")
        await error(content, 404, "NOT_FOUND")
      }
    }
    await error(await download(id), 401, "UNAUTHENTICATED")
  }
  const document = await create()
  assert.deepEqual(
    await data(await patch(document.id, { visibility: "ARCHIVES" })),
    { id: document.id }
  )
  assert.deepEqual(await data(await approve(document.id)), { id: document.id })
  const restrictedVersion = await data<{ id: string }>(
    await version(document.id),
    201
  )
  assert.deepEqual(Object.keys(restrictedVersion), ["id"])
  await error(await getDocument(document.id, "secretaire"), 404, "NOT_FOUND")
})

it("hérite de la visibilité de la réunion et valide les filtres", async () => {
  const meeting = await meetingForMember()
  const linked = await create({ meetingId: meeting.id })
  const uploaded = await data<Version>(await version(linked.id), 201)
  const fileId = uploaded.file!.id
  assert.equal(
    (await data<Document>(await getDocument(linked.id, "membre"))).id,
    linked.id
  )
  await error(await getDocument(linked.id, "yanis"), 404, "NOT_FOUND")
  await error(await download(fileId, "yanis"), 404, "NOT_FOUND")
  assert.equal(
    (await data<Document>(await getDocument(linked.id, "admin"))).id,
    linked.id
  )
  assert.equal((await download(fileId, "admin")).status, 200)
  const query = `?meetingId=${meeting.id}`
  const list = await data<(Document & { latestVersion: number | null })[]>(
    await backend.docs.GET(request(DOCUMENTS + query, "membre"))
  )
  assert.deepEqual(
    list.map(({ id }) => id),
    [linked.id]
  )
  assert.equal(list[0]?.latestVersion, 1)
  const adminList = await data<Document[]>(
    await backend.docs.GET(request(DOCUMENTS + query, "admin"))
  )
  assert.deepEqual(
    adminList.map(({ id }) => id),
    [linked.id]
  )
  const byMeetingTitle = await data<Document[]>(
    await backend.docs.GET(
      request(
        DOCUMENTS +
          query +
          "&excludeArchived=true&q=" +
          encodeURIComponent(meeting.title),
        "membre"
      )
    )
  )
  assert.deepEqual(
    byMeetingTitle.map(({ id }) => id),
    [linked.id]
  )
  const contradictory = await data<Document[]>(
    await backend.docs.GET(
      request(DOCUMENTS + "?status=ARCHIVED&excludeArchived=true", "archives")
    )
  )
  assert.deepEqual(contradictory, [])
  assert.deepEqual(
    await data(await backend.docs.GET(request(DOCUMENTS + query, "yanis"))),
    []
  )
  for (const invalid of [
    "?pageSize=101",
    "?page=1e6",
    "?status=DONE",
    "?type=TXT",
    "?page=1&page=2",
    "?meetingId=bad",
  ]) {
    await error(
      await backend.docs.GET(request(DOCUMENTS + invalid, "secretaire")),
      400,
      "VALIDATION_ERROR"
    )
  }
})

it("distingue une version historique sans binaire d’un fichier référencé indisponible", async () => {
  const historical = await backend.db.documentVersion.findFirstOrThrow({
    where: { isHistorical: true },
  })
  const detail = await data<Document>(
    await getDocument(historical.documentId, "president")
  )
  const item = detail.versions.find(({ id }) => id === historical.id)
  assert.ok(item?.isHistorical)
  assert.equal(item.file, null)
  const document = await create()
  const uploaded = await data<Version>(await version(document.id), 201)
  const stored = await backend.db.storedFile.findUniqueOrThrow({
    where: { id: uploaded.file!.id },
  })
  await unlink(join(storage, stored.storageKey))
  await error(
    await download(stored.id, "president"),
    503,
    "FILE_STORAGE_UNAVAILABLE"
  )
  assert.equal(
    (await data<Document>(await getDocument(document.id, "president")))
      .versions[0].file?.id,
    stored.id
  )
  await error(await download(randomUUID(), "president"), 404, "NOT_FOUND")
})

it("rejette les noms impropres, les contenus incompatibles et les tailles excessives", async () => {
  const document = await create()
  const invalid = upload("faux.pdf")
  await error(
    await version(document.id, invalid),
    415,
    "UNSUPPORTED_MEDIA_TYPE"
  )
  await error(
    await version(
      document.id,
      upload(
        "faux.pdf",
        new Blob(["%PDF-1.7\nforme tronquée"], { type: "application/pdf" })
      )
    ),
    415,
    "UNSUPPORTED_MEDIA_TYPE"
  )
  await error(
    await version(
      document.id,
      upload("faux.docx", new Blob(["PK\u0003\u0004"]))
    ),
    415,
    "UNSUPPORTED_MEDIA_TYPE"
  )
  await error(
    await version(document.id, upload("../privé.txt")),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await version(document.id, upload("privé\\note.txt")),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await version(document.id, upload("note.txt", new Blob([]))),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await version(document.id, upload("note.txt", undefined, { extra: "1" })),
    400,
    "VALIDATION_ERROR"
  )
  await error(
    await version(document.id, new FormData()),
    400,
    "VALIDATION_ERROR"
  )
  const fileOverLimit = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], {
    type: "text/plain",
  })
  const bodyOverLimit = new Blob([new Uint8Array(11 * 1024 * 1024)], {
    type: "text/plain",
  })
  await error(
    await version(document.id, upload("grande.txt", fileOverLimit)),
    413,
    "PAYLOAD_TOO_LARGE"
  )
  await error(
    await version(document.id, upload("grande.txt", bodyOverLimit)),
    413,
    "PAYLOAD_TOO_LARGE"
  )
  assert.equal(
    (await data<Document>(await getDocument(document.id, "secretaire")))
      .versions.length,
    0
  )

  const png = Uint8Array.from(
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6Xn2foAAAAASUVORK5CYII=",
      "base64"
    )
  )
  const stored = await data<Version>(
    await version(
      document.id,
      upload("image.png", new Blob([png], { type: "image/png" }))
    ),
    201
  )
  const response = await download(stored.file!.id, "secretaire")
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), png)
})

it("numérote les dépôts simultanés sans conflit et garde le dernier en tête", async () => {
  const document = await create()
  const responses = await Promise.all([
    version(document.id, upload("alpha.txt")),
    version(document.id, upload("béta.txt")),
  ])
  const versions = await Promise.all(
    responses.map((response) => data<Version>(response, 201))
  )
  assert.deepEqual(versions.map(({ number }) => number).sort(), [1, 2])
  const detail = await data<Document>(
    await getDocument(document.id, "secretaire")
  )
  assert.deepEqual(
    detail.versions.map(({ number }) => number),
    [2, 1]
  )
  const [old, recent] = versions
  const firstOwner = await backend.db.storedFile.findUniqueOrThrow({
    where: { id: old.file!.id },
  })
  assert.equal(firstOwner.documentVersionId, old.id)
  assert.equal(firstOwner.agendaProposalId, null)
  assert.notEqual(firstOwner.id, firstOwner.storageKey)
  assert.match(firstOwner.checksum ?? "", /^[a-f\d]{64}$/)
  assert.equal(
    await backend.db.auditEvent.count({
      where: { entityId: document.id, operation: "DOCUMENT_VERSION_ADDED" },
    }),
    2
  )
  const recentContent = await download(recent.file!.id, "secretaire")
  assert.equal(recentContent.status, 200)
  await recentContent.arrayBuffer()
})

it("applique les droits et le quota d’agenda, même pour deux dépôts concurrents", async () => {
  const meeting = await meetingForMember()
  const proposal = await backend.db.agendaProposal.create({
    data: {
      meetingId: meeting.id,
      authorMemberId: members.get("membre")!,
      title: "Pièces de préparation",
    },
  })
  await error(await attach(proposal.id, "president"), 403, "FORBIDDEN")
  await error(await attach(proposal.id, "yanis"), 404, "NOT_FOUND")
  for (let count = 0; count < 4; count++)
    await data<FileDto>(await attach(proposal.id), 201)
  const race = await Promise.all([attach(proposal.id), attach(proposal.id)])
  assert.deepEqual(race.map(({ status }) => status).sort(), [201, 409])
  const last = await data<FileDto>(
    race.find(({ status }) => status === 201)!,
    201
  )
  await error(
    race.find(({ status }) => status === 409)!,
    409,
    "AGENDA_ATTACHMENT_LIMIT"
  )
  const stored = await backend.db.storedFile.findUniqueOrThrow({
    where: { id: last.id },
  })
  assert.equal(stored.documentVersionId, null)
  assert.equal(stored.agendaProposalId, proposal.id)
  const detail = await data<{ attachments: FileDto[] }>(
    await backend.agenda.GET(
      request(proposalPath(proposal.id), "membre"),
      params(proposal.id)
    )
  )
  assert.equal(detail.attachments.length, 5)
  const response = await download(last.id, "president")
  assert.equal(response.status, 200)
  await response.arrayBuffer()
  await error(await download(last.id, "yanis"), 404, "NOT_FOUND")
  await error(await download(last.id, "archives"), 404, "NOT_FOUND")
  const second = await backend.db.agendaProposal.create({
    data: {
      meetingId: meeting.id,
      authorMemberId: members.get("membre")!,
      title: "Point de contrôle",
    },
  })
  await backend.db.meeting.update({
    where: { id: meeting.id },
    data: { status: "IN_PROGRESS" },
  })
  await error(await attach(second.id), 409, "AGENDA_LOCKED")
  assert.equal(
    await backend.db.storedFile.count({
      where: { agendaProposalId: second.id },
    }),
    0
  )
  assert.equal(
    await backend.db.auditEvent.count({
      where: { entityId: proposal.id, operation: "AGENDA_ATTACHMENT_ADDED" },
    }),
    5
  )
})

it("compense un échec de commit et préserve la base lorsque le stockage tombe en panne", async () => {
  const document = await create()
  const beforeFiles = (await readdir(storage)).sort()
  const beforeRows = await backend.db.storedFile.count()
  await withConnection(run, async (connection) => {
    await connection.query(`
      CREATE FUNCTION fail_document_version_commit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.operation = 'DOCUMENT_VERSION_ADDED' THEN
          RAISE EXCEPTION 'test du commit différé' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
      END $$;
      CREATE CONSTRAINT TRIGGER fail_document_version_commit
      AFTER INSERT ON audit_events DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION fail_document_version_commit();
    `)
    try {
      await error(await version(document.id), 500, "INTERNAL_ERROR")
      const countBefore = await backend.db.document.count()
      await error(
        await backend.docs.POST(
          request(
            DOCUMENTS,
            "secretaire",
            "POST",
            upload("init.txt", undefined, { title: "Rollback complet" })
          )
        ),
        500,
        "INTERNAL_ERROR"
      )
      assert.equal(await backend.db.document.count(), countBefore)
    } finally {
      await connection.query(
        "DROP TRIGGER fail_document_version_commit ON audit_events; DROP FUNCTION fail_document_version_commit()"
      )
    }
  })
  assert.equal(await backend.db.storedFile.count(), beforeRows)
  assert.deepEqual((await readdir(storage)).sort(), beforeFiles)
  assert.equal(
    await backend.db.documentVersion.count({
      where: { documentId: document.id },
    }),
    0
  )

  const blocker = join(storage, "volume-indisponible")
  await writeFile(blocker, "Un fichier occupe le chemin du volume")
  process.env.FILE_STORAGE_DIR = blocker
  backend.env.resetEnvCache()
  try {
    await error(await version(document.id), 503, "FILE_STORAGE_UNAVAILABLE")
  } finally {
    process.env.FILE_STORAGE_DIR = storage
    backend.env.resetEnvCache()
    await unlink(blocker)
  }
  assert.equal(
    await backend.db.documentVersion.count({
      where: { documentId: document.id },
    }),
    0
  )
  assert.equal(await backend.db.storedFile.count(), beforeRows)
})
