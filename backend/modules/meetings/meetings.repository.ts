import type {
  AgendaStatus,
  MeetingStatus,
  NotificationKind,
  Prisma,
} from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  MeetingDetailDto,
  MeetingNoticeDto,
  MeetingSummaryDto,
  Paginated,
} from "./meetings.dto"

import { hasCapability } from "../auth/permissions"

/* -------------------------------- Helpers Date/Heure ------------------------ */

export function toCivilDate(value: Date): string {
  return value.toISOString().slice(0, 10)
}

export function toLocalTime(value: Date): string {
  return value.toISOString().slice(11, 16)
}

export function fromCivilDate(civilDate: string): Date {
  return new Date(`${civilDate}T00:00:00.000Z`)
}

export function fromLocalTime(localTime: string): Date {
  return new Date(`1970-01-01T${localTime}:00.000Z`)
}

function toIsoOrNull(value: Date | null): string | null {
  return value ? value.toISOString() : null
}

/* -------------------------------- Périmètre de lecture ---------------------- */

export function buildVisibilityWhere(actor: Actor): Prisma.MeetingWhereInput {
  if (actor.role === "PRESIDENT" || actor.role === "SECRETARY") {
    return {}
  }

  const orClauses: Prisma.MeetingWhereInput[] = []

  if (actor.member?.id) {
    orClauses.push({
      participants: { some: { memberId: actor.member.id } },
    })
  }

  if (actor.role === "ARCHIVIST") {
    orClauses.push({
      status: { in: ["CLOSED", "MINUTES_SIGNED"] },
    })
  }

  if (orClauses.length === 0) {
    return { id: { in: [] } }
  }

  return { OR: orClauses }
}

/* -------------------------------- Sélections & Mapping ---------------------- */

const meetingSummarySelect = {
  id: true,
  title: true,
  meetingDate: true,
  startTime: true,
  endTime: true,
  location: true,
  description: true,
  status: true,
  invitationsSentAt: true,
  startedAt: true,
  closedAt: true,
  _count: { select: { participants: true } },
} as const

type MeetingSummaryRow = {
  id: string
  title: string
  meetingDate: Date
  startTime: Date
  endTime: Date
  location: string
  description: string
  status: MeetingStatus
  invitationsSentAt: Date | null
  startedAt: Date | null
  closedAt: Date | null
  _count: { participants: number }
}

export function toMeetingSummaryDto(row: MeetingSummaryRow): MeetingSummaryDto {
  return {
    id: row.id,
    title: row.title,
    meetingDate: toCivilDate(row.meetingDate),
    startTime: toLocalTime(row.startTime),
    endTime: toLocalTime(row.endTime),
    location: row.location,
    description: row.description,
    status: row.status,
    invitationsSentAt: toIsoOrNull(row.invitationsSentAt),
    startedAt: toIsoOrNull(row.startedAt),
    closedAt: toIsoOrNull(row.closedAt),
    participantsCount: row._count.participants,
  }
}

/* -------------------------------- Lectures ---------------------------------- */

export async function findMeetingNotices(
  db: DbClient,
  accountId: string,
  page: number
): Promise<Paginated<MeetingNoticeDto>> {
  const size = 25
  const where: Prisma.NotificationWhereInput = {
    recipientAccountId: accountId,
    targetType: "MEETING",
    kind: { in: ["CONVOCATION", "REUNION_MODIFIEE", "REUNION_ANNULEE"] },
    archivedAt: null,
    deletedAt: null,
  }
  const total = await db.notification.count({ where })
  const rows =
    page > Math.ceil(total / size)
      ? []
      : await db.notification.findMany({
          where,
          select: {
            id: true,
            targetId: true,
            title: true,
            detail: true,
            createdAt: true,
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * size,
          take: size,
        })
  return {
    data: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
    page: { number: page, size, total },
  }
}

export async function findVisibleMeetings(
  db: DbClient,
  actor: Actor,
  params: {
    from?: string
    to?: string
    status?: MeetingStatus
    q?: string
    page: number
    pageSize: number
  }
) {
  const visibilityWhere = buildVisibilityWhere(actor)
  const filters: Prisma.MeetingWhereInput[] = [visibilityWhere]

  if (params.from || params.to) {
    filters.push({
      meetingDate: {
        ...(params.from ? { gte: fromCivilDate(params.from) } : {}),
        ...(params.to ? { lte: fromCivilDate(params.to) } : {}),
      },
    })
  }

  if (params.status) {
    filters.push({ status: params.status })
  }

  if (params.q) {
    filters.push({
      OR: [
        { title: { contains: params.q, mode: "insensitive" } },
        { location: { contains: params.q, mode: "insensitive" } },
        { description: { contains: params.q, mode: "insensitive" } },
      ],
    })
  }

  const where: Prisma.MeetingWhereInput = { AND: filters }

  const total = await db.meeting.count({ where })
  if (params.page > Math.ceil(total / params.pageSize))
    return { total, rows: [] }
  const rows = await db.meeting.findMany({
    where,
    select: meetingSummarySelect,
    orderBy: [{ meetingDate: "asc" }, { startTime: "asc" }, { id: "asc" }],
    skip: (params.page - 1) * params.pageSize,
    take: params.pageSize,
  })

  return {
    total,
    rows: rows.map(toMeetingSummaryDto),
  }
}

const participantSelect = {
  id: true,
  memberId: true,
  mandateId: true,
  attendance: true,
  attendanceRecordedAt: true,
  member: { select: { fullName: true } },
  mandate: {
    select: {
      kind: true,
      function: true,
      seatId: true,
      seat: { select: { label: true } },
      startDate: true,
      endDate: true,
    },
  },
} as const

type ParticipantRow = Prisma.MeetingParticipantGetPayload<{
  select: typeof participantSelect
}>

function representatives(participants: ParticipantRow[], date: Date) {
  const bySeat = new Map<string, ParticipantRow>()
  for (const participant of participants) {
    const { mandate, attendance } = participant
    if (
      attendance !== true ||
      date < mandate.startDate ||
      date > mandate.endDate
    )
      continue
    if (mandate.kind === "TITULAR" || !bySeat.has(mandate.seatId)) {
      bySeat.set(mandate.seatId, participant)
    }
  }
  return bySeat
}

export async function removeIneligibleOpenVotes(
  tx: Tx,
  meetingId: string,
  date: Date
) {
  const participants = await tx.meetingParticipant.findMany({
    where: { meetingId },
    select: participantSelect,
  })
  const validIds = [...representatives(participants, date).values()].map(
    ({ id }) => id
  )
  return tx.ballotVote.deleteMany({
    where: {
      meetingId,
      ballot: { state: "OPEN" },
      ...(validIds.length ? { participationId: { notIn: validIds } } : {}),
    },
  })
}

export async function findVisibleMeetingDetail(
  db: DbClient,
  actor: Actor,
  id: string
): Promise<MeetingDetailDto | null> {
  const visibilityWhere = buildVisibilityWhere(actor)
  const canReadAllProposals = hasCapability(actor.role, "agenda.readProposals")

  const row = await db.meeting.findFirst({
    where: {
      AND: [{ id }, visibilityWhere],
    },
    select: {
      ...meetingSummarySelect,
      participants: {
        select: participantSelect,
        orderBy: [{ member: { fullName: "asc" } }, { id: "asc" }],
      },
      agendaProposals: {
        where: canReadAllProposals ? undefined : { status: "APPROVED" },
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          sortOrder: true,
          authorMemberId: true,
          author: { select: { fullName: true } },
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      },
    },
  })

  if (!row) return null
  const representedSeats = representatives(row.participants, row.meetingDate)
  const openBallotsCount = await countOpenBallotsForMeeting(db, id)

  return {
    ...toMeetingSummaryDto(row),
    participants: row.participants.map((p) => ({
      id: p.id,
      memberId: p.memberId,
      fullName: p.member.fullName,
      mandateId: p.mandateId,
      attendance: p.attendance,
      attendanceRecordedAt: toIsoOrNull(p.attendanceRecordedAt),
      mandate: {
        kind: p.mandate.kind,
        function: p.mandate.function,
        seatId: p.mandate.seatId,
        seatLabel: p.mandate.seat.label,
      },
      representsSeat: representedSeats.get(p.mandate.seatId)?.id === p.id,
    })),
    agenda: row.agendaProposals.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      status: item.status as AgendaStatus,
      sortOrder: item.sortOrder,
      authorMemberId: item.authorMemberId,
      authorName: item.author.fullName,
    })),
    openBallotsCount,
  }
}

export function findMeetingForUpdate(tx: Tx, id: string) {
  return tx.meeting.findUnique({
    where: { id },
    select: {
      ...meetingSummarySelect,
      participants: {
        select: {
          id: true,
          memberId: true,
          mandateId: true,
          attendance: true,
          attendanceRecordedAt: true,
        },
      },
      agendaProposals: {
        where: { status: "APPROVED" },
        select: { id: true },
        take: 1,
      },
    },
  })
}

/* -------------------------------- Écritures --------------------------------- */

export function insertMeeting(
  tx: Tx,
  data: {
    title: string
    meetingDate: string
    startTime: string
    endTime: string
    location: string
    description: string
  }
) {
  return tx.meeting.create({
    data: {
      title: data.title,
      meetingDate: fromCivilDate(data.meetingDate),
      startTime: fromLocalTime(data.startTime),
      endTime: fromLocalTime(data.endTime),
      location: data.location,
      description: data.description,
      status: "PLANNED",
    },
    select: { id: true },
  })
}

export function updateMeetingFields(
  tx: Tx,
  id: string,
  data: {
    title?: string
    meetingDate?: string
    startTime?: string
    endTime?: string
    location?: string
    description?: string
  }
) {
  return tx.meeting.update({
    where: { id },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.meetingDate !== undefined
        ? { meetingDate: fromCivilDate(data.meetingDate) }
        : {}),
      ...(data.startTime !== undefined
        ? { startTime: fromLocalTime(data.startTime) }
        : {}),
      ...(data.endTime !== undefined
        ? { endTime: fromLocalTime(data.endTime) }
        : {}),
      ...(data.location !== undefined ? { location: data.location } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
    },
    select: { id: true },
  })
}

export async function replaceMeetingParticipants(
  tx: Tx,
  meetingId: string,
  entries: ReadonlyArray<{ memberId: string; mandateId: string }>
) {
  const existing = await tx.meetingParticipant.findMany({
    where: { meetingId },
    select: { id: true, memberId: true, mandateId: true },
  })

  const nextByMember = new Map(entries.map((e) => [e.memberId, e.mandateId]))
  const existingByMember = new Map(existing.map((e) => [e.memberId, e]))

  const removedOrChangedIds = existing
    .filter((p) => {
      const nextMandate = nextByMember.get(p.memberId)
      return !nextMandate || nextMandate !== p.mandateId
    })
    .map((p) => p.id)

  if (removedOrChangedIds.length > 0) {
    await tx.ballotVote.deleteMany({
      where: {
        meetingId,
        participationId: { in: removedOrChangedIds },
        ballot: { state: "OPEN" },
      },
    })
    await tx.meetingParticipant.deleteMany({
      where: { id: { in: removedOrChangedIds } },
    })
  }

  const toCreate = entries.filter((e) => {
    const prev = existingByMember.get(e.memberId)
    return !prev || prev.mandateId !== e.mandateId
  })

  if (toCreate.length > 0) {
    await tx.meetingParticipant.createMany({
      data: toCreate.map((e) => ({
        meetingId,
        memberId: e.memberId,
        mandateId: e.mandateId,
      })),
    })
  }
}

export async function updateParticipantsAttendance(
  tx: Tx,
  meetingId: string,
  entries: ReadonlyArray<{ participantId: string; attendance: boolean | null }>,
  recordedAt: Date
) {
  for (const entry of entries) {
    await tx.meetingParticipant.update({
      where: { id: entry.participantId, meetingId },
      data: {
        attendance: entry.attendance,
        attendanceRecordedAt: recordedAt,
      },
    })
  }
}

export function countOpenBallotsForMeeting(tx: DbClient, meetingId: string) {
  return tx.ballot.count({
    where: {
      meetingId,
      state: "OPEN",
    },
  })
}

export function setMeetingInvitationsSentAt(
  tx: Tx,
  meetingId: string,
  sentAt: Date
) {
  return tx.meeting.update({
    where: { id: meetingId },
    data: { invitationsSentAt: sentAt },
    select: { id: true },
  })
}

export function setMeetingStatus(
  tx: Tx,
  meetingId: string,
  data: {
    status: MeetingStatus
    startedAt?: Date
    closedAt?: Date
  }
) {
  return tx.meeting.update({
    where: { id: meetingId },
    data: {
      status: data.status,
      ...(data.startedAt !== undefined ? { startedAt: data.startedAt } : {}),
      ...(data.closedAt !== undefined ? { closedAt: data.closedAt } : {}),
    },
    select: { id: true },
  })
}

/* -------------------------------- Notifications & Audit --------------------- */

export async function findActiveAccountsByMemberIds(
  db: DbClient,
  memberIds: readonly string[]
) {
  if (memberIds.length === 0) return []
  return db.account.findMany({
    where: {
      memberId: { in: [...memberIds] },
      isActive: true,
    },
    select: {
      id: true,
      memberId: true,
    },
  })
}

export async function findPreviouslyNotifiedActiveAccounts(
  db: DbClient,
  meetingId: string
) {
  const notifications = await db.notification.findMany({
    where: {
      targetType: "MEETING",
      targetId: meetingId,
      kind: "CONVOCATION",
      recipient: { isActive: true },
    },
    select: {
      recipientAccountId: true,
    },
    distinct: ["recipientAccountId"],
  })

  return notifications.map((n) => n.recipientAccountId)
}

export async function insertMeetingNotifications(
  tx: Tx,
  params: {
    recipientAccountIds: readonly string[]
    senderAccountId: string
    senderName: string
    kind: Extract<
      NotificationKind,
      "CONVOCATION" | "REUNION_MODIFIEE" | "REUNION_ANNULEE"
    >
    title: string
    preview: string
    detail: string
    context: string
    dedupePrefix: string
    meetingId: string
  }
) {
  if (params.recipientAccountIds.length === 0) return

  const uniqueRecipients = [...new Set(params.recipientAccountIds)]

  await tx.notification.createMany({
    data: uniqueRecipients.map((recipientAccountId) => ({
      recipientAccountId,
      senderAccountId: params.senderAccountId,
      senderName: params.senderName,
      kind: params.kind,
      category: "MEETINGS",
      priority: params.kind === "REUNION_ANNULEE" ? "IMPORTANTE" : "NORMALE",
      title: params.title,
      preview: params.preview,
      detail: params.detail,
      context: params.context,
      dedupeKey: `${params.dedupePrefix}:${recipientAccountId}`,
      targetType: "MEETING",
      targetId: params.meetingId,
    })),
    skipDuplicates: true,
  })
}

export function insertAuditEvent(
  tx: Tx,
  params: {
    actorAccountId: string
    operation: string
    entityId: string
    details?: Prisma.InputJsonValue
  }
) {
  return tx.auditEvent.create({
    data: {
      actorAccountId: params.actorAccountId,
      operation: params.operation,
      entityType: "MEETING",
      entityId: params.entityId,
      details: params.details,
    },
  })
}
