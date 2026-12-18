import type { Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"

import { buildAgendaProposalVisibilityWhere } from "../agenda/agenda.repository"
import { buildDocumentVisibilityWhere } from "../documents/documents.access"
import { fileMetadataSelect } from "./files.dto"

type FileParent = { agendaProposalId: string } | { documentVersionId: string }
type FileInsert = Pick<
  Prisma.StoredFileUncheckedCreateInput,
  "id" | "originalName" | "sizeBytes" | "mimeType" | "storageKey" | "checksum"
>

export function insertStoredFile(
  tx: Tx,
  metadata: FileInsert,
  parent: FileParent
) {
  return tx.storedFile.create({
    data: { ...metadata, ...parent },
    select: fileMetadataSelect,
  })
}

export async function isStorageKeyReferenced(tx: Tx, storageKey: string) {
  return (
    (await tx.storedFile.findUnique({
      where: { storageKey },
      select: { id: true },
    })) !== null
  )
}

export function findVisibleFile(db: DbClient, actor: Actor, id: string) {
  return db.storedFile.findFirst({
    where: {
      id,
      OR: [
        { agendaProposal: { is: buildAgendaProposalVisibilityWhere(actor) } },
        {
          documentVersion: {
            is: { document: buildDocumentVisibilityWhere(actor) },
          },
        },
      ],
    },
    select: {
      storageKey: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
    },
  })
}
