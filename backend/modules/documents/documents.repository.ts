import type { Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { ListDocumentsQuery } from "./documents.dto"

import { fileMetadataSelect, toFileMetadataDto } from "../files/files.dto"
import {
  buildVisibilityWhere,
  toCivilDate,
} from "../meetings/meetings.repository"
import { buildDocumentVisibilityWhere } from "./documents.access"

const documentSelect = {
  id: true,
  reference: true,
  title: true,
  description: true,
  type: true,
  status: true,
  visibility: true,
  meetingId: true,
  updatedAt: true,
  archivedAt: true,
} satisfies Prisma.DocumentSelect

const versionSelect = {
  id: true,
  number: true,
  filename: true,
  note: true,
  versionDate: true,
  authorName: true,
  isHistorical: true,
  file: { select: fileMetadataSelect },
} satisfies Prisma.DocumentVersionSelect

export type DocumentRow = Prisma.DocumentGetPayload<{
  select: typeof documentSelect
}>
type VersionRow = Prisma.DocumentVersionGetPayload<{
  select: typeof versionSelect
}>

export function toDocumentDto(row: DocumentRow) {
  return {
    ...row,
    updatedAt: row.updatedAt?.toISOString() ?? null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  }
}

export function toVersionDto(row: VersionRow) {
  return {
    ...row,
    versionDate: row.versionDate ? toCivilDate(row.versionDate) : null,
    file: row.file ? toFileMetadataDto(row.file) : null,
  }
}

export async function findDocumentPage(
  db: DbClient,
  actor: Actor,
  query: ListDocumentsQuery
) {
  const needle = query.q?.replace(/[\\%_]/g, "\\$&")
  const where: Prisma.DocumentWhereInput = {
    AND: [
      buildDocumentVisibilityWhere(actor),
      {
        meetingId: query.meetingId,
        type: query.type,
        status: query.excludeArchived
          ? { equals: query.status, not: "ARCHIVED" }
          : query.status,
        OR: needle
          ? [
              { reference: { contains: needle, mode: "insensitive" } },
              { title: { contains: needle, mode: "insensitive" } },
              { description: { contains: needle, mode: "insensitive" } },
              { meeting: { title: { contains: needle, mode: "insensitive" } } },
            ]
          : undefined,
      },
    ],
  }
  const total = await db.document.count({ where })
  const rows =
    query.page > Math.ceil(total / query.pageSize)
      ? []
      : await db.document.findMany({
          where,
          select: {
            ...documentSelect,
            versions: {
              select: { number: true },
              orderBy: { number: "desc" },
              take: 1,
            },
          },
          orderBy: [
            { updatedAt: { sort: "desc", nulls: "last" } },
            { id: "asc" },
          ],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        })
  return { rows, total }
}

export async function findVisibleDocument(
  db: DbClient,
  actor: Actor,
  id: string
) {
  const row = await db.document.findFirst({
    where: { AND: [{ id }, buildDocumentVisibilityWhere(actor)] },
    select: {
      ...documentSelect,
      versions: { select: versionSelect, orderBy: { number: "desc" } },
    },
  })
  if (!row) return null
  const { versions, ...document } = row
  return { ...toDocumentDto(document), versions: versions.map(toVersionDto) }
}

export function findDocumentForMutation(tx: Tx, id: string) {
  return tx.document.findUnique({ where: { id }, select: documentSelect })
}

export function findDocumentMeeting(tx: Tx, actor: Actor, id: string) {
  return tx.meeting.findFirst({
    where: { AND: [{ id }, buildVisibilityWhere(actor)] },
    select: { id: true },
  })
}

export async function allocateDocumentReference(tx: Tx, year: string) {
  const prefix = `DOC-${year}-`
  const existing = await tx.document.findMany({
    where: { reference: { startsWith: prefix } },
    select: { reference: true },
  })
  let latest = BigInt(0)
  for (const { reference } of existing) {
    const suffix = reference.slice(prefix.length)
    if (!/^\d+$/.test(suffix)) continue
    const number = BigInt(suffix)
    if (number > latest) latest = number
  }
  return prefix + String(latest + BigInt(1)).padStart(3, "0")
}

export function insertDocument(
  tx: Tx,
  data: Prisma.DocumentUncheckedCreateInput
) {
  return tx.document.create({ data, select: documentSelect })
}

export function updateDocumentRecord(
  tx: Tx,
  id: string,
  data: Prisma.DocumentUncheckedUpdateInput
) {
  return tx.document.update({ where: { id }, data, select: documentSelect })
}

export async function nextVersionNumber(tx: Tx, documentId: string) {
  const { _max } = await tx.documentVersion.aggregate({
    where: { documentId },
    _max: { number: true },
  })
  return (_max.number ?? 0) + 1
}

export function insertVersion(
  tx: Tx,
  data: Prisma.DocumentVersionUncheckedCreateInput
) {
  return tx.documentVersion.create({ data, select: versionSelect })
}
