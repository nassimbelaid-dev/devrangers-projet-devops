import type {
  MinutesStatus,
  NotificationKind,
  Prisma,
} from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { AuditOperation } from "../audit/audit.catalog"
import type { Actor } from "../auth/auth.dto"
import type { MinutesDetailDto, MinutesSummaryDto } from "./minutes.dto"

import { record } from "../audit/audit.service"
import {
  buildVisibilityWhere,
  toCivilDate,
  toLocalTime,
} from "../meetings/meetings.repository"
import { emit } from "../notifications/notifications.emission"

export const MINUTES_SNAPSHOT_VERSION = 1

/* -------------------------------- Périmètre de lecture ---------------------- */

export function buildMinutesVisibilityWhere(
  actor: Actor
): Prisma.MeetingMinutesWhereInput {
  const canReadDraft =
    actor.role === "ADMIN" ||
    actor.role === "PRESIDENT" ||
    actor.role === "SECRETARY"

  const meetingVisibility = buildVisibilityWhere(actor)

  if (canReadDraft) {
    return { meeting: meetingVisibility }
  }

  return {
    AND: [
      { status: { in: ["SIGNED", "ARCHIVED"] } },
      { meeting: meetingVisibility },
    ],
  }
}

/* -------------------------------- Sélections & Mapping ---------------------- */

const minutesSelect = {
  id: true,
  meetingId: true,
  reference: true,
  status: true,
  version: true,
  summary: true,
  nextSteps: true,
  correctionNote: true,
  updatedAt: true,
  submittedAt: true,
  returnedAt: true,
  signedAt: true,
  archivedAt: true,
  secretaryName: true,
  presidentName: true,
  signedByName: true,
  archivedByName: true,
  snapshotVersion: true,
  officialSnapshot: true,
  meeting: {
    select: {
      id: true,
      title: true,
      meetingDate: true,
      startTime: true,
      endTime: true,
      location: true,
      status: true,
    },
  },
} satisfies Prisma.MeetingMinutesSelect

type MinutesRow = Prisma.MeetingMinutesGetPayload<{
  select: typeof minutesSelect
}>

function toIsoOrNull(val: Date | null): string | null {
  return val ? val.toISOString() : null
}

export function readMinutesMeetingTitle(
  snapshot: Prisma.JsonValue
): string | null {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
    return null
  const meeting = snapshot.meeting
  if (!meeting || typeof meeting !== "object" || Array.isArray(meeting))
    return null
  return typeof meeting.title === "string" ? meeting.title : null
}

function toSummaryDto(row: MinutesRow): MinutesSummaryDto {
  return {
    id: row.id,
    meetingId: row.meetingId,
    reference: row.reference,
    status: row.status,
    version: row.version,
    summary: row.summary,
    nextSteps: row.nextSteps,
    correctionNote: row.correctionNote,
    updatedAt: toIsoOrNull(row.updatedAt),
    submittedAt: toIsoOrNull(row.submittedAt),
    returnedAt: toIsoOrNull(row.returnedAt),
    signedAt: toIsoOrNull(row.signedAt),
    archivedAt: toIsoOrNull(row.archivedAt),
    secretaryName: row.secretaryName,
    presidentName: row.presidentName,
    signedByName: row.signedByName,
    archivedByName: row.archivedByName,
    snapshotVersion: row.snapshotVersion,
    meeting: {
      id: row.meeting.id,
      title:
        row.status === "DRAFT"
          ? row.meeting.title
          : (readMinutesMeetingTitle(row.officialSnapshot) ?? row.reference),
      meetingDate: toCivilDate(row.meeting.meetingDate),
      startTime: toLocalTime(row.meeting.startTime),
      endTime: toLocalTime(row.meeting.endTime),
      location: row.meeting.location,
      status: row.meeting.status,
    },
  }
}

/* -------------------------------- Référence atomique ------------------------ */

export async function allocateNextMinutesReference(
  tx: Tx,
  year: number
): Promise<string> {
  const prefix = `PV-${year}-`
  const existing = await tx.meetingMinutes.findMany({
    where: { reference: { startsWith: prefix } },
    select: { reference: true },
  })

  let maxSeq = 0
  const pattern = new RegExp(`^PV-${year}-(\\d+)$`)
  for (const row of existing) {
    const match = pattern.exec(row.reference)
    if (match) {
      const seq = Number.parseInt(match[1], 10)
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`
}

/* -------------------------------- Capture officielle ------------------------ */

export async function buildOfficialMinutesSnapshot(
  tx: DbClient,
  meetingId: string
): Promise<Prisma.InputJsonValue> {
  const meeting = await tx.meeting.findUniqueOrThrow({
    where: { id: meetingId },
    select: {
      id: true,
      title: true,
      meetingDate: true,
      startTime: true,
      endTime: true,
      location: true,
      description: true,
      status: true,
      startedAt: true,
      closedAt: true,
      participants: {
        select: {
          id: true,
          memberId: true,
          attendance: true,
          attendanceRecordedAt: true,
          member: { select: { fullName: true } },
          mandate: {
            select: {
              kind: true,
              function: true,
              seat: { select: { id: true, label: true } },
            },
          },
        },
        orderBy: [{ member: { fullName: "asc" } }, { id: "asc" }],
      },
      agendaProposals: {
        where: { status: "APPROVED" },
        select: {
          id: true,
          title: true,
          description: true,
          sortOrder: true,
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      },
      decisions: {
        select: {
          id: true,
          reference: true,
          title: true,
          description: true,
          decisionDate: true,
          status: true,
          finalSource: true,
          ballots: {
            select: {
              id: true,
              state: true,
              result: {
                select: {
                  quorumPercent: true,
                  majorityPercent: true,
                  activeSeatCount: true,
                  representedSeatCount: true,
                  quorumMinSeats: true,
                  participationPercent: true,
                  forCount: true,
                  againstCount: true,
                  abstainCount: true,
                  votesCast: true,
                  uncastCount: true,
                  expressedCount: true,
                  quorumReached: true,
                  outcome: true,
                },
              },
            },
            take: 1,
          },
          actions: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
              assignee: { select: { id: true, fullName: true } },
            },
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          },
        },
        orderBy: [{ decisionDate: "desc" }, { id: "asc" }],
      },
    },
  })

  return {
    snapshotVersion: MINUTES_SNAPSHOT_VERSION,
    capturedAt: new Date().toISOString(),
    meeting: {
      id: meeting.id,
      title: meeting.title,
      meetingDate: toCivilDate(meeting.meetingDate),
      startTime: toLocalTime(meeting.startTime),
      endTime: toLocalTime(meeting.endTime),
      location: meeting.location,
      description: meeting.description,
      status: meeting.status,
      startedAt: toIsoOrNull(meeting.startedAt),
      closedAt: toIsoOrNull(meeting.closedAt),
    },
    participants: meeting.participants.map((p) => ({
      id: p.id,
      memberId: p.memberId,
      fullName: p.member.fullName,
      attendance: p.attendance,
      attendanceRecordedAt: toIsoOrNull(p.attendanceRecordedAt),
      mandateKind: p.mandate.kind,
      mandateFunction: p.mandate.function,
      seatId: p.mandate.seat.id,
      seatLabel: p.mandate.seat.label,
    })),
    agenda: meeting.agendaProposals.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      sortOrder: a.sortOrder,
    })),
    decisions: meeting.decisions.map((d) => {
      const ballot = d.ballots[0]
      const res = ballot?.result
      return {
        id: d.id,
        reference: d.reference,
        title: d.title,
        description: d.description,
        decisionDate: toCivilDate(d.decisionDate),
        status: d.status,
        finalSource: d.finalSource,
        ballotResult: res
          ? {
              quorumPercent: Number(res.quorumPercent).toFixed(2),
              majorityPercent: Number(res.majorityPercent).toFixed(2),
              activeSeatCount: res.activeSeatCount,
              representedSeatCount: res.representedSeatCount,
              quorumMinSeats: res.quorumMinSeats,
              participationPercent: res.participationPercent,
              forCount: res.forCount,
              againstCount: res.againstCount,
              abstainCount: res.abstainCount,
              votesCast: res.votesCast,
              uncastCount: res.uncastCount,
              expressedCount: res.expressedCount,
              quorumReached: res.quorumReached,
              outcome: res.outcome,
            }
          : null,
        actions: d.actions.map((act) => ({
          id: act.id,
          title: act.title,
          status: act.status,
          priority: act.priority,
          dueDate: toCivilDate(act.dueDate),
          assigneeId: act.assignee.id,
          assigneeName: act.assignee.fullName,
        })),
      }
    }),
  }
}

/* -------------------------------- Lectures ---------------------------------- */

export async function findVisibleMinutesList(
  db: DbClient,
  actor: Actor,
  params: {
    status?: MinutesStatus
    meetingId?: string
    q?: string
    page: number
    pageSize: number
  }
): Promise<{ total: number; rows: MinutesSummaryDto[] }> {
  const visibilityWhere = buildMinutesVisibilityWhere(actor)
  const filters: Prisma.MeetingMinutesWhereInput[] = [visibilityWhere]

  if (params.status) filters.push({ status: params.status })
  if (params.meetingId) filters.push({ meetingId: params.meetingId })

  const where: Prisma.MeetingMinutesWhereInput = { AND: filters }
  const orderBy = [{ updatedAt: "desc" }, { id: "asc" }] as const

  if (params.q) {
    const query = params.q.toLowerCase()
    const rows = await db.meetingMinutes.findMany({
      where,
      select: minutesSelect,
      orderBy: [...orderBy],
    })
    const matches = []
    for (const row of rows) {
      const snapshot =
        row.status === "DRAFT"
          ? await buildOfficialMinutesSnapshot(db, row.meetingId)
          : row.officialSnapshot
      if (
        [
          row.reference,
          row.summary,
          row.nextSteps,
          row.secretaryName,
          row.presidentName,
          row.signedByName,
          JSON.stringify(snapshot),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      )
        matches.push(row)
    }
    const offset = (params.page - 1) * params.pageSize
    return {
      total: matches.length,
      rows: matches.slice(offset, offset + params.pageSize).map(toSummaryDto),
    }
  }

  const [total, rows] = await Promise.all([
    db.meetingMinutes.count({ where }),
    db.meetingMinutes.findMany({
      where,
      select: minutesSelect,
      orderBy: [...orderBy],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
  ])

  return {
    total,
    rows: rows.map(toSummaryDto),
  }
}

export async function findVisibleMinutesById(
  db: DbClient,
  actor: Actor,
  id: string
): Promise<MinutesDetailDto | null> {
  const visibilityWhere = buildMinutesVisibilityWhere(actor)
  const row = await db.meetingMinutes.findFirst({
    where: { AND: [{ id }, visibilityWhere] },
    select: minutesSelect,
  })
  if (!row) return null

  return {
    ...toSummaryDto(row),
    officialSnapshot: row.status === "DRAFT" ? null : row.officialSnapshot,
    draftPreview:
      row.status === "DRAFT"
        ? await buildOfficialMinutesSnapshot(db, row.meetingId)
        : null,
  }
}

export function findMinutesForUpdate(tx: Tx, id: string) {
  return tx.meetingMinutes.findUnique({
    where: { id },
    select: {
      id: true,
      meetingId: true,
      reference: true,
      status: true,
      version: true,
      summary: true,
      nextSteps: true,
      meeting: {
        select: {
          id: true,
          title: true,
          status: true,
          meetingDate: true,
        },
      },
    },
  })
}

/* -------------------------------- Notifications & Audit --------------------- */

export async function insertMinutesNotifications(
  tx: Tx,
  params: {
    roles: ReadonlyArray<"PRESIDENT" | "SECRETARY" | "ARCHIVIST">
    senderAccountId: string
    senderName: string
    kind: Extract<
      NotificationKind,
      "PV_SIGNATURE" | "PV_CORRECTION" | "PV_SIGNE" | "PV_ARCHIVES"
    >
    title: string
    preview: string
    detail: string
    context: string
    dedupePrefix: string
    minutesId: string
  }
) {
  const recipients = await tx.account.findMany({
    where: {
      role: { in: [...params.roles] },
      isActive: true,
    },
    select: { id: true },
  })
  if (recipients.length === 0) return

  await emit(
    tx,
    recipients.map((r) => ({
      recipientAccountId: r.id,
      senderAccountId: params.senderAccountId,
      senderName: params.senderName,
      kind: params.kind,
      category: "MINUTES",
      priority: "NORMALE",
      title: params.title,
      preview: params.preview,
      detail: params.detail,
      context: params.context,
      dedupeKey: `${params.dedupePrefix}:${r.id}`,
      targetType: "MINUTES",
      targetId: params.minutesId,
    }))
  )
}

export function insertMinutesAuditEvent(
  tx: Tx,
  params: {
    actorAccountId: string
    operation: AuditOperation
    entityId: string
    details?: Prisma.InputJsonValue
  }
) {
  return record(tx, { ...params, entityType: "MINUTES" })
}
