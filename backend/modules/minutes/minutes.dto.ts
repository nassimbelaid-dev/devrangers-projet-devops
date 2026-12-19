import { z } from "zod"

import type { MinutesStatus, Prisma } from "@/generated/prisma/client"

const uuidSchema = z.string().uuid("Identifiant UUID invalide")
export const minutesTextBodyLimit = 184 * 1024

export const minutesIdSchema = uuidSchema
export const meetingIdForMinutesSchema = uuidSchema

export const listMinutesQuerySchema = z
  .object({
    status: z.enum(["DRAFT", "TO_SIGN", "SIGNED", "ARCHIVED"]).optional(),
    meetingId: uuidSchema.optional(),
    q: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()

export const createMinutesSchema = z
  .object({
    summary: z.string().max(20_000).optional(),
    nextSteps: z.string().max(10_000).optional(),
  })
  .strict()

export const updateMinutesSchema = z
  .object({
    summary: z.string().max(20_000).optional(),
    nextSteps: z.string().max(10_000).optional(),
  })
  .strict()
  .refine(
    (data) => data.summary !== undefined || data.nextSteps !== undefined,
    { message: "Au moins un champ (summary ou nextSteps) est requis" }
  )

export const returnMinutesSchema = z
  .object({
    correctionNote: z
      .string()
      .trim()
      .min(1, "La note de correction est obligatoire")
      .max(5_000),
  })
  .strict()

export const signMinutesSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
  })
  .strict()

export type ListMinutesQuery = z.infer<typeof listMinutesQuerySchema>
export type CreateMinutesInput = z.infer<typeof createMinutesSchema>
export type UpdateMinutesInput = z.infer<typeof updateMinutesSchema>
export type ReturnMinutesInput = z.infer<typeof returnMinutesSchema>
export type SignMinutesInput = z.infer<typeof signMinutesSchema>

export type MinutesMeetingSummaryDto = {
  id: string
  title: string
  meetingDate: string
  startTime: string
  endTime: string
  location: string
  status: string
}

export type MinutesSummaryDto = {
  id: string
  meetingId: string
  reference: string
  status: MinutesStatus
  version: number
  summary: string
  nextSteps: string
  correctionNote: string | null
  updatedAt: string | null
  submittedAt: string | null
  returnedAt: string | null
  signedAt: string | null
  archivedAt: string | null
  secretaryName: string | null
  presidentName: string | null
  signedByName: string | null
  archivedByName: string | null
  snapshotVersion: number | null
  meeting: MinutesMeetingSummaryDto
}

export type MinutesDetailDto = MinutesSummaryDto & {
  officialSnapshot: Prisma.JsonValue | null
  draftPreview: Prisma.InputJsonValue | null
}
