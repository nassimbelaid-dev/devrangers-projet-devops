import type { DecisionStatus, Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  AdoptedDecisionContractDto,
  DecisionBlockedReason,
  DecisionDto,
  DecisionNoticeDto,
} from "./decisions.dto"

import { buildVisibilityWhere } from "../meetings/meetings.repository"

/* -------------------------------- Sélections & Mapping ---------------------- */

const decisionSelect = {
  id: true,
  reference: true,
  meetingId: true,
  meeting: { select: { title: true, status: true } },
  agendaProposalId: true,
  title: true,
  description: true,
  decisionDate: true,
  status: true,
  finalSource: true,
  archivedAt: true,
  ballots: {
    select: {
      id: true,
      state: true,
      result: {
        select: {
          outcome: true,
        },
      },
    },
    take: 1,
  },
} satisfies Prisma.DecisionSelect

type DecisionRow = Prisma.DecisionGetPayload<{
  select: typeof decisionSelect
}>

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function deriveBlockedReason(
  row: Pick<DecisionRow, "status" | "ballots">
): DecisionBlockedReason | null {
  const ballot = row.ballots[0]
  if (
    row.status === "PENDING" &&
    ballot?.state === "CLOSED" &&
    ballot.result?.outcome === "QUORUM_NOT_REACHED"
  ) {
    return "QUORUM_NOT_REACHED"
  }
  return null
}

export function toDecisionDto(row: DecisionRow): DecisionDto {
  const ballot = row.ballots[0] ?? null
  return {
    id: row.id,
    reference: row.reference,
    meetingId: row.meetingId,
    meetingTitle: row.meeting.title,
    meetingStatus: row.meeting.status,
    agendaProposalId: row.agendaProposalId,
    title: row.title,
    description: row.description,
    decisionDate: formatDateOnly(row.decisionDate),
    status: row.status,
    finalSource: row.finalSource,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    ballotId: ballot ? ballot.id : null,
    blockedReason: deriveBlockedReason(row),
  }
}

export function toAdoptedDecisionContractDto(
  row: Pick<
    DecisionRow,
    "id" | "reference" | "title" | "decisionDate" | "status"
  >
): AdoptedDecisionContractDto | null {
  if (row.status !== "ADOPTED") return null
  return {
    id: row.id,
    reference: row.reference,
    title: row.title,
    decisionDate: formatDateOnly(row.decisionDate),
    status: "ADOPTED",
  }
}

/* -------------------------------- Lectures ---------------------------------- */

export async function findVisibleDecisions(
  db: DbClient,
  actor: Actor,
  params: {
    meetingId?: string
    status?: DecisionStatus
    q?: string
    page: number
    pageSize: number
  }
) {
  const visibilityWhere = buildVisibilityWhere(actor)
  const filters: Prisma.DecisionWhereInput[] = [{ meeting: visibilityWhere }]

  if (params.meetingId) {
    filters.push({ meetingId: params.meetingId })
  }

  if (params.status) {
    filters.push({ status: params.status })
  }

  if (params.q) {
    filters.push({
      OR: [
        { reference: { contains: params.q, mode: "insensitive" } },
        { title: { contains: params.q, mode: "insensitive" } },
        { description: { contains: params.q, mode: "insensitive" } },
        { meeting: { title: { contains: params.q, mode: "insensitive" } } },
      ],
    })
  }

  const where: Prisma.DecisionWhereInput = { AND: filters }

  const total = await db.decision.count({ where })
  if (params.page > Math.ceil(total / params.pageSize))
    return { total, rows: [] }
  const rows = await db.decision.findMany({
    where,
    select: decisionSelect,
    orderBy: [{ decisionDate: "desc" }, { id: "asc" }],
    skip: (params.page - 1) * params.pageSize,
    take: params.pageSize,
  })

  return {
    total,
    rows: rows.map(toDecisionDto),
  }
}

export async function findDecisionNotices(
  db: DbClient,
  accountId: string,
  page: number
) {
  const size = 25
  const where: Prisma.NotificationWhereInput = {
    recipientAccountId: accountId,
    targetType: "DECISION",
    kind: "AVIS_DECISION",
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
  const data: DecisionNoticeDto[] = rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }))
  return { data, page: { number: page, size, total } }
}

export async function findVisibleDecisionById(
  db: DbClient,
  actor: Actor,
  decisionId: string
): Promise<DecisionDto | null> {
  const visibilityWhere = buildVisibilityWhere(actor)

  const row = await db.decision.findFirst({
    where: {
      id: decisionId,
      meeting: visibilityWhere,
    },
    select: decisionSelect,
  })

  return row ? toDecisionDto(row) : null
}

/**
 * Contrat partagé avec le module Actions : revalide côté serveur que la décision
 * est accessible à l'acteur et effectivement au statut ADOPTED.
 */
export async function findVisibleAdoptedDecisionForAction(
  db: DbClient,
  actor: Actor,
  decisionId: string
): Promise<AdoptedDecisionContractDto | null> {
  const [row] = await findVisibleDecisionsForActions(db, actor, [decisionId])
  return row ? toAdoptedDecisionContractDto(row) : null
}

export function findVisibleDecisionsForActions(
  db: DbClient,
  actor: Actor,
  decisionIds: string[]
) {
  return db.decision.findMany({
    where: {
      id: { in: decisionIds },
      meeting: buildVisibilityWhere(actor),
    },
    select: {
      id: true,
      reference: true,
      title: true,
      decisionDate: true,
      status: true,
    },
  })
}

/* -------------------------------- Lectures & Écritures transactionnelles ---- */

export function findMeetingForDecisionLock(tx: Tx, meetingId: string) {
  return tx.meeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      title: true,
      status: true,
      meetingDate: true,
    },
  })
}

export function findAgendaProposalForDecision(tx: Tx, proposalId: string) {
  return tx.agendaProposal.findUnique({
    where: { id: proposalId },
    select: {
      id: true,
      meetingId: true,
      status: true,
    },
  })
}

export async function allocateNextDecisionReference(
  tx: Tx,
  year: number
): Promise<string> {
  const prefix = `DEC-${year}-`
  const existing = await tx.decision.findMany({
    where: {
      reference: { startsWith: prefix },
    },
    select: { reference: true },
  })

  let maxSeq = 0
  const pattern = new RegExp(`^DEC-${year}-(\\d+)$`)
  for (const row of existing) {
    const match = pattern.exec(row.reference)
    if (match) {
      const seq = Number.parseInt(match[1], 10)
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`
}

export async function insertDecisionRecord(
  tx: Tx,
  data: {
    meetingId: string
    agendaProposalId: string | null
    reference: string
    title: string
    description: string
    decisionDate: Date
  }
): Promise<DecisionDto> {
  const created = await tx.decision.create({
    data: {
      meetingId: data.meetingId,
      agendaProposalId: data.agendaProposalId,
      reference: data.reference,
      title: data.title,
      description: data.description,
      decisionDate: data.decisionDate,
      status: "PENDING",
      finalSource: null,
    },
    select: decisionSelect,
  })

  return toDecisionDto(created)
}

export function insertDecisionAuditEvent(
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
      entityType: "DECISION",
      entityId: params.entityId,
      details: params.details,
    },
  })
}
