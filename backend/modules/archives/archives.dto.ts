import { z } from "zod"

import type { DocumentType } from "@/generated/prisma/client"

const uuidSchema = z.string().uuid("Identifiant UUID invalide")

const civilDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date_invalide")

export const ARCHIVE_TYPES = ["DOCUMENT", "DECISION", "MINUTES"] as const
export type ArchiveEntryType = (typeof ARCHIVE_TYPES)[number]

export const listArchivesQuerySchema = z
  .object({
    type: z.enum(ARCHIVE_TYPES).optional(),
    meetingId: uuidSchema.optional(),
    from: civilDate.optional(),
    to: civilDate.optional(),
    q: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()

export type ListArchivesQuery = z.infer<typeof listArchivesQuerySchema>

export type ArchiveEntryDto = {
  type: ArchiveEntryType
  id: string
  meetingId: string | null
  title: string
  reference: string
  archivedAt: string
  archivedByName: string | null
  meetingTitle: string | null
  documentType?: DocumentType
}
