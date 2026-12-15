import { z } from "zod"

import type {
  AgendaStatus,
  MandateFunction,
  MandateKind,
  MeetingStatus,
} from "@/generated/prisma/client"

/* -------------------------------- Constantes -------------------------------- */

export const MEETING_STATUSES = [
  "PLANNED",
  "IN_PROGRESS",
  "CLOSED",
  "MINUTES_SIGNED",
  "CANCELLED",
] as const satisfies readonly MeetingStatus[]

/** Date civile YYYY-MM-DD (indépendante du fuseau navigateur). */
const civilDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date_invalide")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number)
    const date = new Date(Date.UTC(y, m - 1, d))
    return (
      date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d
    )
  }, "date_invalide")

/** Heure locale HH:mm (00:00 à 23:59, fuseau Africa/Algiers). */
const localTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "heure_invalide")

const uniqueUuidArray = z
  .array(z.string().uuid())
  .refine((ids) => new Set(ids).size === ids.length, "doublons_interdits")

export const meetingIdSchema = z.string().uuid()

/* -------------------------------- Entrées ----------------------------------- */

const pageNumber = z.coerce
  .number()
  .int()
  .min(1)
  .max(Number.MAX_SAFE_INTEGER)
  .default(1)

/** Filtres de lecture (liste et calendrier). */
export const listMeetingsQuerySchema = z
  .object({
    from: civilDate.optional(),
    to: civilDate.optional(),
    status: z.enum(MEETING_STATUSES).optional(),
    q: z.string().trim().max(120).optional(),
    page: pageNumber,
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: "invalid_date_range",
    path: ["to"],
  })

export type ListMeetingsQuery = z.output<typeof listMeetingsQuerySchema>

export const meetingInboxQuerySchema = z.object({ page: pageNumber }).strict()

/** Planification d'une réunion (`POST /api/v1/meetings`). */
export const createMeetingSchema = z
  .object({
    title: z.string().trim().min(1).max(250),
    meetingDate: civilDate,
    startTime: localTime,
    endTime: localTime,
    location: z.string().trim().min(1).max(250),
    description: z.string().trim().max(4000).optional().default(""),
    memberIds: uniqueUuidArray.optional(),
  })
  .strict()
  .refine((m) => m.startTime < m.endTime, {
    message: "end_time_must_follow_start_time",
    path: ["endTime"],
  })

export type CreateMeetingInput = z.output<typeof createMeetingSchema>

/** Modification partielle (`PATCH /api/v1/meetings/{id}`). */
export const updateMeetingSchema = z
  .object({
    title: z.string().trim().min(1).max(250).optional(),
    meetingDate: civilDate.optional(),
    startTime: localTime.optional(),
    endTime: localTime.optional(),
    location: z.string().trim().min(1).max(250).optional(),
    description: z.string().trim().max(4000).optional(),
    memberIds: uniqueUuidArray.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "empty_patch",
  })

export type UpdateMeetingInput = z.output<typeof updateMeetingSchema>

/** Remplacement de la composition des participants (`PUT /api/v1/meetings/{id}/participants`). */
export const replaceParticipantsSchema = z
  .object({
    memberIds: uniqueUuidArray,
  })
  .strict()

export type ReplaceParticipantsInput = z.output<
  typeof replaceParticipantsSchema
>

/** Feuille de présence (`PATCH /api/v1/meetings/{id}/attendance`). */
export const updateAttendanceSchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            participantId: z.string().uuid(),
            attendance: z.boolean().nullable(),
          })
          .strict()
      )
      .min(1)
      .refine(
        (entries) =>
          new Set(entries.map((e) => e.participantId)).size === entries.length,
        "doublons_participants_interdits"
      ),
  })
  .strict()

export type UpdateAttendanceInput = z.output<typeof updateAttendanceSchema>

/* -------------------------------- Sorties ----------------------------------- */

export type MeetingSummaryDto = {
  id: string
  title: string
  meetingDate: string // YYYY-MM-DD
  startTime: string // HH:mm
  endTime: string // HH:mm
  location: string
  description: string
  status: MeetingStatus
  invitationsSentAt: string | null
  startedAt: string | null
  closedAt: string | null
  participantsCount: number
}

export type MeetingParticipantDto = {
  id: string
  memberId: string
  fullName: string
  mandateId: string
  attendance: boolean | null
  attendanceRecordedAt: string | null
  mandate: {
    kind: MandateKind
    function: MandateFunction
    seatId: string
    seatLabel: string
  }
  representsSeat: boolean
}

export type MeetingAgendaItemDto = {
  id: string
  title: string
  description: string
  status: AgendaStatus
  sortOrder: number | null
  authorMemberId: string
  authorName: string
}

export type MeetingDetailDto = MeetingSummaryDto & {
  participants: MeetingParticipantDto[]
  agenda: MeetingAgendaItemDto[]
  openBallotsCount: number
}

export type MeetingNoticeDto = {
  id: string
  targetId: string | null
  title: string
  detail: string
  createdAt: string
}

export type Paginated<T> = {
  data: T[]
  page: { number: number; size: number; total: number }
}
