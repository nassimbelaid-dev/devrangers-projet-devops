import { z } from "zod"

import type { ActionPriority, ActionStatus } from "@/generated/prisma/client"
import type { AdoptedDecisionContractDto } from "../deliberations/decisions.dto"

export const actionIdSchema = z.string().uuid().toLowerCase()
export const ACTION_STATUSES = ["TODO", "IN_PROGRESS", "DONE"] as const
export const KANBAN_COLUMN_LIMIT = 100

const status = z.enum(ACTION_STATUSES)
const civilDate = z
  .string()
  .date()
  .refine((date) => !date.startsWith("0000"))
const positiveInteger = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)

export const listActionsQuerySchema = z
  .object({
    status: status.optional(),
    assigneeMemberId: actionIdSchema.optional(),
    decisionId: actionIdSchema.optional(),
    dueFrom: civilDate.optional(),
    dueTo: civilDate.optional(),
    page: positiveInteger
      .pipe(z.number().int().min(1).safe())
      .optional()
      .default("1"),
    pageSize: positiveInteger
      .pipe(z.number().int().min(1).max(100))
      .optional()
      .default("25"),
  })
  .strict()
  .refine(({ dueFrom, dueTo }) => !dueFrom || !dueTo || dueFrom <= dueTo, {
    path: ["dueTo"],
  })

export const kanbanQuerySchema = z.object({}).strict()

const actionFields = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .refine((text) => !text.includes("\0")),
  description: z
    .string()
    .max(10_000)
    .refine((text) => !text.includes("\0")),
  assigneeMemberId: actionIdSchema,
  dueDate: civilDate,
  priority: z.enum(["LOW", "NORMAL", "HIGH"]),
  decisionId: actionIdSchema.nullable(),
})

export const createActionSchema = actionFields
  .partial({ description: true, priority: true, decisionId: true })
  .extend({ status: status.optional() })
  .strict()

export const updateActionSchema = actionFields
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export const updateActionStatusSchema = z.object({ status }).strict()
export const moveActionSchema = z
  .object({ status, position: z.number().int().min(0).safe() })
  .strict()

export type ListActionsQuery = z.output<typeof listActionsQuerySchema>
export type CreateActionInput = z.output<typeof createActionSchema>
export type UpdateActionInput = z.output<typeof updateActionSchema>
export type MoveActionInput = z.output<typeof moveActionSchema>
export const ACTION_MAX_BODY_BYTES = 64 * 1024

export type ActionDto = {
  id: string
  title: string
  description: string
  assignee: { id: string; fullName: string }
  decision: AdoptedDecisionContractDto | null
  dueDate: string
  priority: ActionPriority
  status: ActionStatus
  sortOrder: number
  overdue: boolean
}

export type KanbanColumnDto = {
  status: ActionStatus
  cards: ActionDto[]
  complete: boolean
}

const algerianDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Africa/Algiers",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export function isActionOverdue(
  status: ActionStatus,
  dueDate: string,
  now: Date
) {
  return (
    status !== "DONE" && dueDate < algerianDate.format(now).padStart(10, "0")
  )
}
