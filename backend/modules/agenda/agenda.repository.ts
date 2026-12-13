import type {
  AgendaStatus,
  NotificationKind,
  Prisma,
} from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { AgendaNoticeDto, AgendaProposalDto } from "./agenda.dto"

import { buildVisibilityWhere } from "../meetings/meetings.repository"

/* -------------------------------- Sélections & Mapping ---------------------- */

const agendaProposalSelect = {
  id: true,
  meetingId: true,
  title: true,
  description: true,
  status: true,
  reviewNote: true,
  reviewedAt: true,
  createdAt: true,
  sortOrder: true,
  _count: { select: { decisions: true, attachments: true } },
  author: {
    select: {
      id: true,
      fullName: true,
    },
  },
  reviewer: {
    select: {
      id: true,
      fullName: true,
    },
  },
  attachments: {
    select: {
      id: true,
      originalName: true,
      sizeBytes: true,
      mimeType: true,
      uploadedAt: true,
    },
    orderBy: [{ uploadedAt: "asc" as const }, { id: "asc" as const }],
  },
} satisfies Prisma.AgendaProposalSelect

type AgendaProposalRow = Prisma.AgendaProposalGetPayload<{
  select: typeof agendaProposalSelect
}>

export function toAgendaProposalDto(row: AgendaProposalRow): AgendaProposalDto {
  return {
    id: row.id,
    meetingId: row.meetingId,
    title: row.title,
    description: row.description,
    status: row.status,
    author: {
      id: row.author.id,
      fullName: row.author.fullName,
    },
    reviewer: row.reviewer
      ? {
          id: row.reviewer.id,
          fullName: row.reviewer.fullName,
        }
      : null,
    reviewNote: row.reviewNote,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    sortOrder: row.sortOrder,
    attachments: row.attachments.map((file) => ({
      id: file.id,
      originalName: file.originalName,
      sizeBytes: file.sizeBytes,
      mimeType: file.mimeType,
      uploadedAt: file.uploadedAt.toISOString(),
    })),
  }
}

/* -------------------------------- Lectures ---------------------------------- */

export async function findOfficialAgendaByMeeting(
  db: DbClient,
  meetingId: string
): Promise<AgendaProposalDto[]> {
  const rows = await db.agendaProposal.findMany({
    where: {
      meetingId,
      status: "APPROVED",
    },
    select: agendaProposalSelect,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  })

  return rows.map(toAgendaProposalDto)
}

export async function findVisibleAgendaProposals(
  db: DbClient,
  params: {
    meetingId: string
    canReadAllProposals: boolean
    authorMemberId?: string
    status?: AgendaStatus
    q?: string
    page: number
    pageSize: number
  }
) {
  const filters: Prisma.AgendaProposalWhereInput[] = [
    { meetingId: params.meetingId },
  ]

  if (!params.canReadAllProposals) {
    filters.push({ status: "APPROVED" })
  }

  if (params.status) {
    filters.push({ status: params.status })
  }

  if (params.q) {
    filters.push({
      OR: [
        { title: { contains: params.q, mode: "insensitive" } },
        { description: { contains: params.q, mode: "insensitive" } },
        { author: { fullName: { contains: params.q, mode: "insensitive" } } },
      ],
    })
  }

  const where: Prisma.AgendaProposalWhereInput = { AND: filters }

  const total = await db.agendaProposal.count({ where })
  if (params.page > Math.ceil(total / params.pageSize))
    return { total, rows: [] }
  const rows = await db.agendaProposal.findMany({
    where,
    select: agendaProposalSelect,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (params.page - 1) * params.pageSize,
    take: params.pageSize,
  })

  return {
    total,
    rows: rows.map((row) => ({
      ...toAgendaProposalDto(row),
      ...(row.author.id === params.authorMemberId && row.status !== "APPROVED"
        ? {
            withdrawalBlockedByReference:
              row._count.decisions > 0 || row._count.attachments > 0,
          }
        : {}),
    })),
  }
}

export async function findAgendaNotices(
  db: DbClient,
  accountId: string,
  page: number
) {
  const size = 25
  const where: Prisma.NotificationWhereInput = {
    recipientAccountId: accountId,
    targetType: "AGENDA",
    kind: { in: ["PROPOSITION_AGENDA", "REVUE_AGENDA"] },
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
  const data: AgendaNoticeDto[] = rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }))
  return { data, page: { number: page, size, total } }
}

export async function findVisibleAgendaProposalById(
  db: DbClient,
  actor: Actor,
  proposalId: string,
  canReadAllProposals: boolean
): Promise<AgendaProposalDto | null> {
  const visibilityWhere = buildVisibilityWhere(actor)

  const row = await db.agendaProposal.findFirst({
    where: {
      id: proposalId,
      meeting: visibilityWhere,
      ...(canReadAllProposals ? {} : { status: "APPROVED" }),
    },
    select: agendaProposalSelect,
  })

  return row ? toAgendaProposalDto(row) : null
}

/* -------------------------------- Lectures transactionnelles ---------------- */

export function findMeetingForAgendaLock(tx: Tx, meetingId: string) {
  return tx.meeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      title: true,
      status: true,
    },
  })
}

export function findProposalForMutation(tx: Tx, proposalId: string) {
  return tx.agendaProposal.findUnique({
    where: { id: proposalId },
    select: {
      id: true,
      meetingId: true,
      authorMemberId: true,
      title: true,
      description: true,
      status: true,
      sortOrder: true,
      meeting: {
        select: {
          id: true,
          title: true,
          status: true,
        },
      },
      _count: {
        select: {
          decisions: true,
          attachments: true,
        },
      },
    },
  })
}

export async function findNextApprovedSortOrder(
  tx: Tx,
  meetingId: string
): Promise<number> {
  const agg = await tx.agendaProposal.aggregate({
    where: {
      meetingId,
      status: "APPROVED",
    },
    _max: {
      sortOrder: true,
    },
  })

  return (agg._max.sortOrder ?? 0) + 1
}

export function findApprovedProposalIdsForMeeting(tx: Tx, meetingId: string) {
  return tx.agendaProposal.findMany({
    where: {
      meetingId,
      status: "APPROVED",
    },
    select: { id: true },
  })
}

/* -------------------------------- Écritures --------------------------------- */

export async function insertAgendaProposal(
  tx: Tx,
  data: {
    meetingId: string
    authorMemberId: string
    title: string
    description: string
  }
): Promise<AgendaProposalDto> {
  const created = await tx.agendaProposal.create({
    data: {
      meetingId: data.meetingId,
      authorMemberId: data.authorMemberId,
      title: data.title,
      description: data.description,
      status: "PROPOSED",
    },
    select: agendaProposalSelect,
  })

  return toAgendaProposalDto(created)
}

export async function updateAgendaProposalContent(
  tx: Tx,
  proposalId: string,
  data: {
    title?: string
    description?: string
  }
): Promise<AgendaProposalDto> {
  const updated = await tx.agendaProposal.update({
    where: { id: proposalId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
    },
    select: agendaProposalSelect,
  })

  return toAgendaProposalDto(updated)
}

export async function reviewAgendaProposalRecord(
  tx: Tx,
  proposalId: string,
  data: {
    status: Extract<AgendaStatus, "APPROVED" | "REJECTED">
    reviewerMemberId: string
    reviewedAt: Date
    sortOrder: number | null
    reviewNote: string | null
  }
): Promise<AgendaProposalDto> {
  const updated = await tx.agendaProposal.update({
    where: { id: proposalId },
    data: {
      status: data.status,
      reviewerMemberId: data.reviewerMemberId,
      reviewedAt: data.reviewedAt,
      sortOrder: data.sortOrder,
      reviewNote: data.reviewNote,
    },
    select: agendaProposalSelect,
  })

  return toAgendaProposalDto(updated)
}

export async function updateApprovedProposalsOrder(
  tx: Tx,
  meetingId: string,
  orderedProposalIds: readonly string[]
): Promise<void> {
  for (let index = 0; index < orderedProposalIds.length; index++) {
    await tx.agendaProposal.update({
      where: {
        id: orderedProposalIds[index],
        meetingId,
      },
      data: {
        sortOrder: index + 1,
      },
    })
  }
}

export function deleteAgendaProposalRecord(tx: Tx, proposalId: string) {
  return tx.agendaProposal.delete({
    where: { id: proposalId },
  })
}

/* -------------------------------- Notifications & Audit --------------------- */

export async function findActivePresidentAccountIds(
  db: DbClient
): Promise<string[]> {
  const accounts = await db.account.findMany({
    where: {
      role: "PRESIDENT",
      isActive: true,
    },
    select: { id: true },
  })

  return accounts.map((a) => a.id)
}

export async function findActiveAccountIdByMemberId(
  db: DbClient,
  memberId: string
): Promise<string | null> {
  const account = await db.account.findFirst({
    where: {
      memberId,
      isActive: true,
    },
    select: { id: true },
  })

  return account?.id ?? null
}

export async function insertAgendaNotifications(
  tx: Tx,
  params: {
    recipientAccountIds: readonly string[]
    senderAccountId: string
    senderName: string
    kind: Extract<NotificationKind, "PROPOSITION_AGENDA" | "REVUE_AGENDA">
    priority?: "NORMALE" | "IMPORTANTE"
    title: string
    preview: string
    detail: string
    context: string
    dedupePrefix: string
    proposalId: string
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
      category: "AGENDA",
      priority: params.priority ?? "NORMALE",
      title: params.title,
      preview: params.preview,
      detail: params.detail,
      context: params.context,
      dedupeKey: `${params.dedupePrefix}:${recipientAccountId}`,
      targetType: "AGENDA",
      targetId: params.proposalId,
    })),
    skipDuplicates: true,
  })
}

export function insertAgendaAuditEvent(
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
      entityType: "AGENDA",
      entityId: params.entityId,
      details: params.details,
    },
  })
}
