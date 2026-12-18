import { NotificationCategory } from "@/generated/prisma/client"
import { z } from "zod"

import type {
  NotificationKind,
  NotificationPriority,
  NotificationTargetType,
  Prisma,
} from "@/generated/prisma/client"

import { Errors } from "../../shared/errors"

export const notificationIdSchema = z.string().uuid().toLowerCase()
export const emptyNotificationQuerySchema = z.object({}).strict()
const positiveInteger = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)

export const listNotificationsQuerySchema = z
  .object({
    view: z.enum(["inbox", "archived"]).default("inbox"),
    read: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    category: z.nativeEnum(NotificationCategory).optional(),
    page: positiveInteger.pipe(z.number().int().min(1).safe()).default("1"),
    pageSize: positiveInteger
      .pipe(z.number().int().min(1).max(100))
      .default("25"),
  })
  .strict()

export const updateNotificationSchema = z
  .object({
    read: z.boolean().optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine(({ read, archived }) => read !== undefined || archived !== undefined)

export function parseNotificationQuery<T>(
  request: Request,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): T {
  const entries = [...new URL(request.url).searchParams]
  const raw = Object.fromEntries(entries)
  if (entries.length !== Object.keys(raw).length) {
    throw Errors.validation("Un filtre ne peut être fourni qu’une fois.")
  }
  return schema.parse(raw)
}

export type ListNotificationsQuery = z.output<
  typeof listNotificationsQuerySchema
>
export type UpdateNotificationInput = z.output<typeof updateNotificationSchema>

export type NotificationTarget = { type: NotificationTargetType; id: string }

export type NotificationDto = {
  id: string
  kind: NotificationKind
  category: NotificationCategory
  priority: NotificationPriority
  title: string
  preview: string
  senderName: string | null
  createdAt: string
  readAt: string | null
  archivedAt: string | null
  target: NotificationTarget | null
  titleKey: string | null
  messageKey: string | null
  templateValues: Prisma.JsonValue
}

export type NotificationDetailDto = NotificationDto & {
  detail: string
  context: string
}

export type NotificationSummaryDto = {
  unreadCount: number
  recent: NotificationDto[]
}
