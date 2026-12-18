import { z } from "zod"

import type {
  DecisionFinalSource,
  DecisionStatus,
  MeetingStatus,
} from "@/generated/prisma/client"

const uuidSchema = z.string().uuid("Identifiant UUID invalide")

export const meetingIdSchema = uuidSchema
export const decisionIdSchema = uuidSchema

const trimmedTitleSchema = z
  .string()
  .trim()
  .min(1, "Le titre est obligatoire")
  .max(250, "Le titre ne doit pas dépasser 250 caractères")

const descriptionSchema = z
  .string()
  .max(10_000, "La description ne doit pas dépasser 10 000 caractères")

export const listDecisionsQuerySchema = z
  .object({
    meetingId: uuidSchema.optional(),
    status: z.enum(["PENDING", "ADOPTED", "REJECTED"]).optional(),
    q: z.string().trim().min(1).max(200).optional(),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(Number.MAX_SAFE_INTEGER)
      .default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()

export const decisionsInboxQuerySchema = listDecisionsQuerySchema.pick({
  page: true,
})

export const createDecisionSchema = z
  .object({
    title: trimmedTitleSchema,
    description: descriptionSchema.optional(),
    agendaProposalId: uuidSchema.nullable().optional(),
  })
  .strict()

export type ListDecisionsQuery = z.infer<typeof listDecisionsQuerySchema>
export type CreateDecisionInput = z.infer<typeof createDecisionSchema>

export type DecisionBlockedReason = "QUORUM_NOT_REACHED"

export type DecisionDto = {
  id: string
  reference: string
  meetingId: string
  meetingTitle: string
  meetingStatus: MeetingStatus
  agendaProposalId: string | null
  title: string
  description: string
  decisionDate: string
  status: DecisionStatus
  finalSource: DecisionFinalSource | null
  archivedAt: string | null
  ballotId: string | null
  blockedReason: DecisionBlockedReason | null
}

export type DecisionNoticeDto = {
  id: string
  targetId: string | null
  title: string
  detail: string
  createdAt: string
}

/**
 * Contrat minimal exposé au module Actions pour le rattachement d'une action
 * à une décision adoptée (y compris issue d'une reprise historique).
 */
export type AdoptedDecisionContractDto = {
  id: string
  reference: string
  title: string
  decisionDate: string
  status: Extract<DecisionStatus, "ADOPTED">
}
