import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { StagedUpload } from "../files/file-storage"
import type {
  CreateDocumentInput,
  ListDocumentsQuery,
  UpdateDocumentInput,
} from "./documents.dto"
import type { DocumentRow } from "./documents.repository"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { record } from "../audit/audit.service"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { insertStoredFile } from "../files/files.repository"
import { runWithUpload } from "../files/files.service"
import { fromCivilDate } from "../meetings/meetings.repository"
import { canReadDocumentVisibility } from "./documents.access"
import {
  allocateDocumentReference,
  findDocumentForMutation,
  findDocumentMeeting,
  findDocumentPage,
  findVisibleDocument,
  insertDocument,
  insertVersion,
  nextVersionNumber,
  toDocumentDto,
  toVersionDto,
  updateDocumentRecord,
} from "./documents.repository"

const algiersDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Algiers",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export function listDocuments(actor: Actor, query: ListDocumentsQuery) {
  return readDb.$transaction(
    async (tx) => {
      const { rows, total } = await findDocumentPage(tx, actor, query)
      return {
        data: rows.map(({ versions, ...row }) => ({
          ...toDocumentDto(row),
          latestVersion: versions[0]?.number ?? null,
        })),
        page: { number: query.page, size: query.pageSize, total },
      }
    },
    { isolationLevel: "RepeatableRead" }
  )
}

export async function getDocument(actor: Actor, id: string) {
  const result = await readDb.$transaction(
    (tx) => findVisibleDocument(tx, actor, id),
    {
      isolationLevel: "RepeatableRead",
    }
  )
  if (!result) throw Errors.notFound("Document introuvable.")
  return result
}

async function requireDocumentManager(tx: Tx, actor: Actor) {
  const current = await revalidateActor(tx, actor)
  requireCapability(current, "documents.manage")
  return current
}

async function requireMutableDocument(tx: Tx, id: string) {
  const document = await findDocumentForMutation(tx, id)
  if (!document) throw Errors.notFound("Document introuvable.")
  if (document.status === "ARCHIVED") {
    throw new AppError(
      409,
      "DOCUMENT_STATE_CONFLICT",
      "Un document archivé est immuable."
    )
  }
  return document
}

function projectMutation(actor: Actor, document: DocumentRow) {
  return canReadDocumentVisibility(actor, document.visibility)
    ? toDocumentDto(document)
    : { id: document.id }
}

async function validateMeeting(
  tx: Tx,
  actor: Actor,
  meetingId?: string | null
) {
  if (meetingId && !(await findDocumentMeeting(tx, actor, meetingId))) {
    throw Errors.notFound("Réunion introuvable.")
  }
}

async function addVersionInTransaction(
  tx: Tx,
  actor: Actor,
  documentId: string,
  staged: StagedUpload,
  note: string,
  date: string
) {
  const number = await nextVersionNumber(tx, documentId)
  const { originalName } = staged.metadata
  await staged.promote()
  const version = await insertVersion(tx, {
    documentId,
    number,
    filename: originalName,
    note,
    versionDate: fromCivilDate(date),
    authorAccountId: actor.accountId,
    authorName: `${actor.firstName} ${actor.lastName}`.trim(),
  })
  const file = await insertStoredFile(tx, staged.metadata, {
    documentVersionId: version.id,
  })
  await record(tx, {
    actorAccountId: actor.accountId,
    operation: "DOCUMENT_VERSION_ADDED",
    entityType: "document",
    entityId: documentId,
    details: { versionId: version.id, number, fileId: file.id },
  })
  return toVersionDto({ ...version, file })
}

export function createDocument(
  actor: Actor,
  input: CreateDocumentInput,
  file?: File,
  note = ""
) {
  requireCapability(actor, "documents.manage")
  const work = async (tx: Tx, staged?: StagedUpload) => {
    const current = await requireDocumentManager(tx, actor)
    await validateMeeting(tx, current, input.meetingId)
    const now = new Date()
    const date = algiersDate.format(now)
    const reference = await allocateDocumentReference(tx, date.slice(0, 4))
    const document = await insertDocument(tx, {
      ...input,
      reference,
      updatedAt: now,
    })
    await record(tx, {
      actorAccountId: current.accountId,
      operation: "DOCUMENT_CREATED",
      entityType: "document",
      entityId: document.id,
      details: {
        reference,
        visibility: document.visibility,
        meetingId: document.meetingId,
      },
    })
    const version = staged
      ? await addVersionInTransaction(
          tx,
          current,
          document.id,
          staged,
          note,
          date
        )
      : null
    if (!canReadDocumentVisibility(current, document.visibility))
      return { id: document.id }
    const dto = toDocumentDto(document)
    return version ? { ...dto, versions: [version] } : dto
  }
  return file ? runWithUpload(file, work) : runInCommitteeTransaction(work)
}

export function updateDocument(
  actor: Actor,
  id: string,
  input: UpdateDocumentInput
) {
  return runInCommitteeTransaction(async (tx) => {
    const current = await requireDocumentManager(tx, actor)
    const previous = await requireMutableDocument(tx, id)
    await validateMeeting(tx, current, input.meetingId)
    const fields = (Object.keys(input) as (keyof UpdateDocumentInput)[]).filter(
      (key) => input[key] !== previous[key]
    )
    if (fields.length === 0) return projectMutation(current, previous)

    const document = await updateDocumentRecord(tx, id, {
      ...input,
      updatedAt: new Date(),
    })
    await record(tx, {
      actorAccountId: current.accountId,
      operation: "DOCUMENT_UPDATED",
      entityType: "document",
      entityId: id,
      details: {
        fields,
        visibility: document.visibility,
        meetingId: document.meetingId,
      },
    })
    return projectMutation(current, document)
  })
}

export function approveDocument(actor: Actor, id: string) {
  return runInCommitteeTransaction(async (tx) => {
    const current = await requireDocumentManager(tx, actor)
    const previous = await requireMutableDocument(tx, id)
    if (previous.status !== "DRAFT") {
      throw new AppError(
        409,
        "DOCUMENT_STATE_CONFLICT",
        "Seul un brouillon peut être validé."
      )
    }
    const document = await updateDocumentRecord(tx, id, {
      status: "APPROVED",
      updatedAt: new Date(),
    })
    await record(tx, {
      actorAccountId: current.accountId,
      operation: "DOCUMENT_APPROVED",
      entityType: "document",
      entityId: id,
      details: { status: document.status },
    })
    return projectMutation(current, document)
  })
}

export function addDocumentVersion(
  actor: Actor,
  id: string,
  file: File,
  note: string
) {
  requireCapability(actor, "documents.manage")
  return runWithUpload(file, async (tx, staged) => {
    const current = await requireDocumentManager(tx, actor)
    const document = await requireMutableDocument(tx, id)
    const now = new Date()
    const version = await addVersionInTransaction(
      tx,
      current,
      id,
      staged,
      note,
      algiersDate.format(now)
    )
    await updateDocumentRecord(tx, id, { updatedAt: now })
    return canReadDocumentVisibility(current, document.visibility)
      ? version
      : { id: version.id }
  })
}
