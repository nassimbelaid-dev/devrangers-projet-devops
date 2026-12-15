import { z } from "zod"

import type { AgendaStatus } from "@/generated/prisma/client"

const uuidSchema = z.string().uuid("Identifiant UUID invalide")

export const meetingIdSchema = uuidSchema
export const proposalIdSchema = uuidSchema

const trimmedTitleSchema = z
  .string()
  .trim()
  .min(1, "Le titre est obligatoire")
  .max(250, "Le titre ne doit pas dépasser 250 caractères")

const descriptionSchema = z
  .string()
  .max(10_000, "La description ne doit pas dépasser 10 000 caractères")

const pageNumber = z.coerce
  .number()
  .int()
  .min(1)
  .max(Number.MAX_SAFE_INTEGER)
  .default(1)

export const listAgendaProposalsQuerySchema = z
  .object({
    meetingId: uuidSchema,
    status: z.enum(["PROPOSED", "APPROVED", "REJECTED"]).optional(),
    q: z.string().trim().min(1).max(200).optional(),
    page: pageNumber,
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()

export const agendaInboxQuerySchema = z.object({ page: pageNumber }).strict()

export const createAgendaProposalSchema = z
  .object({
    title: trimmedTitleSchema,
    description: descriptionSchema.optional(),
  })
  .strict()

export const updateAgendaProposalSchema = z
  .object({
    title: trimmedTitleSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .strict()
  .refine(
    (data) => data.title !== undefined || data.description !== undefined,
    {
      message: "Au moins un champ parmi title et description est requis",
    }
  )

export const reviewAgendaProposalSchema = z.discriminatedUnion("decision", [
  z
    .object({
      decision: z.literal("APPROVED"),
    })
    .strict(),
  z
    .object({
      decision: z.literal("REJECTED"),
      reviewNote: z
        .string()
        .trim()
        .min(1, "Un motif de rejet non vide est obligatoire")
        .max(2000, "Le motif de rejet ne doit pas dépasser 2000 caractères"),
    })
    .strict(),
])

export const reorderAgendaSchema = z
  .object({
    proposalIds: z
      .array(uuidSchema)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "La liste ne doit pas contenir d'identifiants en double",
      }),
  })
  .strict()

export type ListAgendaProposalsQuery = z.infer<
  typeof listAgendaProposalsQuerySchema
>
export type CreateAgendaProposalInput = z.infer<
  typeof createAgendaProposalSchema
>
export type UpdateAgendaProposalInput = z.infer<
  typeof updateAgendaProposalSchema
>
export type ReviewAgendaProposalInput = z.infer<
  typeof reviewAgendaProposalSchema
>
export type ReorderAgendaInput = z.infer<typeof reorderAgendaSchema>

export type AgendaAttachmentDto = {
  id: string
  originalName: string
  sizeBytes: number
  mimeType: string
  uploadedAt: string
}

export type AgendaProposalDto = {
  id: string
  meetingId: string
  title: string
  description: string
  status: AgendaStatus
  author: {
    id: string
    fullName: string
  }
  reviewer: {
    id: string
    fullName: string
  } | null
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
  sortOrder: number | null
  attachments: AgendaAttachmentDto[]
  withdrawalBlockedByReference?: boolean
}

export type AgendaNoticeDto = {
  id: string
  targetId: string | null
  title: string
  detail: string
  createdAt: string
}
