import { z } from "zod"

import type { AccountRole, Prisma } from "@/generated/prisma/client"

const uuid = z.string().uuid().toLowerCase()
const pageNumber = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().safe().min(1))

export const auditInstant = z
  .string()
  .datetime({ offset: true })
  .regex(
    /^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/
  )

export const auditEntityType = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)
  .toUpperCase()
export const auditOperationCode = z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/)

export const listAuditEventsQuerySchema = z
  .object({
    from: auditInstant.transform((value) => new Date(value)).optional(),
    to: auditInstant.transform((value) => new Date(value)).optional(),
    actorAccountId: uuid.optional(),
    entityType: auditEntityType.optional(),
    operation: auditOperationCode.optional(),
    page: pageNumber.default("1"),
    pageSize: pageNumber.refine((value) => value <= 100).default("25"),
  })
  .strict()
  .refine(({ from, to }) => !from || !to || from < to, { path: ["to"] })

export type ListAuditEventsQuery = z.output<typeof listAuditEventsQuerySchema>

export type AuditDetails = Record<string, Prisma.InputJsonValue | null>

export type AuditEventDto = {
  id: string
  occurredAt: string
  actorAccountId: string | null
  actor: {
    currentName: string
    currentRole: AccountRole
    isActive: boolean
  } | null
  operation: string
  entityType: string
  entityId: string
  details: AuditDetails | null
}

export type AuditFiltersDto = {
  actors: {
    id: string
    currentName: string
    isActive: boolean
  }[]
  operations: string[]
  entityTypes: string[]
}
