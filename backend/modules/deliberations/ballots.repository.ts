import type {
  BallotOutcome,
  MandateFunction,
  MandateKind,
  Prisma,
  VoteChoice,
} from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  BallotDetailDto,
  BallotRepresentativeDto,
  BallotResultDto,
  BallotSummaryDto,
} from "./ballots.dto"

import { buildVisibilityWhere } from "../meetings/meetings.repository"

export const BALLOT_RULE_VERSION = "v1"
export const BALLOT_SNAPSHOT_VERSION = 1

/* -------------------------------- Calcul exact des seuils & résultats ------- */

function parsePercentToBasisPoints(percentStr: string): number {
  const num = Number(percentStr)
  return Math.round(num * 100)
}

export function computeBallotOutcome(params: {
  quorumPercent: string
  majorityPercent: string
  activeSeatCount: number
  representedSeatCount: number
  forCount: number
  againstCount: number
  abstainCount: number
}): {
  quorumMinSeats: number
  participationPercent: number
  votesCast: number
  uncastCount: number
  expressedCount: number
  quorumReached: boolean
  outcome: BallotOutcome
} {
  const quorumBps = parsePercentToBasisPoints(params.quorumPercent)
  const majorityBps = parsePercentToBasisPoints(params.majorityPercent)

  // ceil(activeSeatCount * quorumPercent / 100) en arithmétique entière exacte
  const quorumMinSeats =
    params.activeSeatCount === 0
      ? 0
      : Math.ceil((params.activeSeatCount * quorumBps) / 10_000)

  const quorumReached =
    params.activeSeatCount > 0 && params.representedSeatCount >= quorumMinSeats

  const participationPercent =
    params.activeSeatCount === 0
      ? 0
      : Math.round((params.representedSeatCount * 100) / params.activeSeatCount)

  const votesCast = params.forCount + params.againstCount + params.abstainCount
  const uncastCount = Math.max(0, params.representedSeatCount - votesCast)
  const expressedCount = params.forCount + params.againstCount

  let outcome: BallotOutcome
  if (!quorumReached) {
    outcome = "QUORUM_NOT_REACHED"
  } else if (
    expressedCount > 0 &&
    params.forCount * 10_000 > majorityBps * expressedCount
  ) {
    outcome = "ADOPTED"
  } else {
    outcome = "REJECTED"
  }

  return {
    quorumMinSeats,
    participationPercent,
    votesCast,
    uncastCount,
    expressedCount,
    quorumReached,
    outcome,
  }
}

/* -------------------------------- Résolution des sièges & représentants ----- */

type MeetingParticipantForBallot = {
  id: string
  memberId: string
  mandateId: string
  attendance: boolean | null
  attendanceRecordedAt: Date | null
  member: { fullName: string }
  mandate: {
    id: string
    kind: MandateKind
    function: MandateFunction
    seatId: string
    seat: { label: string }
    startDate: Date
    endDate: Date
  }
}

export type ResolvedSeatRepresentation = {
  seatId: string
  seatLabel: string
  participationId: string
  memberId: string
  fullName: string
  mandateId: string
  mandateKind: MandateKind
  mandateFunction: MandateFunction
}

/**
 * Détermine pour une réunion à `meetingDate` :
 * - le nombre de sièges actifs (au moins un mandat couvrant le jour de séance, bornes inclusives, même non invité)
 * - la carte des sièges représentés (titulaire actif présent prioritaire, sinon suppléant actif présent).
 */
export async function resolveMeetingRepresentation(
  db: DbClient,
  meetingId: string,
  meetingDate: Date
) {
  const [activeMandates, participants] = await Promise.all([
    db.mandate.findMany({
      where: {
        startDate: { lte: meetingDate },
        endDate: { gte: meetingDate },
      },
      select: { seatId: true },
      distinct: ["seatId"],
    }),
    db.meetingParticipant.findMany({
      where: { meetingId },
      select: {
        id: true,
        memberId: true,
        mandateId: true,
        attendance: true,
        attendanceRecordedAt: true,
        member: { select: { fullName: true } },
        mandate: {
          select: {
            id: true,
            kind: true,
            function: true,
            seatId: true,
            seat: { select: { label: true } },
            startDate: true,
            endDate: true,
          },
        },
      },
      orderBy: [{ member: { fullName: "asc" } }, { id: "asc" }],
    }),
  ])

  const activeSeatCount = activeMandates.length
  const bySeat = new Map<string, ResolvedSeatRepresentation>()

  for (const p of participants) {
    const { mandate, attendance } = p
    if (
      attendance !== true ||
      meetingDate < mandate.startDate ||
      meetingDate > mandate.endDate
    ) {
      continue
    }

    if (mandate.kind === "TITULAR" || !bySeat.has(mandate.seatId)) {
      bySeat.set(mandate.seatId, {
        seatId: mandate.seatId,
        seatLabel: mandate.seat.label,
        participationId: p.id,
        memberId: p.memberId,
        fullName: p.member.fullName,
        mandateId: mandate.id,
        mandateKind: mandate.kind,
        mandateFunction: mandate.function,
      })
    }
  }

  return {
    activeSeatCount,
    participants,
    representativesBySeat: bySeat,
  }
}

/* -------------------------------- Sélections & Mapping ---------------------- */

const ballotSelect = {
  id: true,
  meetingId: true,
  decisionId: true,
  state: true,
  quorumPercent: true,
  majorityPercent: true,
  openedAt: true,
  closedAt: true,
  decision: {
    select: {
      reference: true,
      title: true,
    },
  },
  result: {
    select: {
      capturedAt: true,
      quorumPercent: true,
      majorityPercent: true,
      ruleVersion: true,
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
      snapshotVersion: true,
      quorumReached: true,
      outcome: true,
      representationSnapshot: true,
    },
  },
} satisfies Prisma.BallotSelect

type BallotRow = Prisma.BallotGetPayload<{ select: typeof ballotSelect }>

function toDecimalString(val: Prisma.Decimal | string | number): string {
  return Number(val).toFixed(2)
}

function mapResultDto(
  result: NonNullable<BallotRow["result"]>
): BallotResultDto {
  return {
    capturedAt: result.capturedAt ? result.capturedAt.toISOString() : null,
    quorumPercent: toDecimalString(result.quorumPercent),
    majorityPercent: toDecimalString(result.majorityPercent),
    ruleVersion: result.ruleVersion,
    activeSeatCount: result.activeSeatCount,
    representedSeatCount: result.representedSeatCount,
    quorumMinSeats: result.quorumMinSeats,
    participationPercent: result.participationPercent,
    forCount: result.forCount,
    againstCount: result.againstCount,
    abstainCount: result.abstainCount,
    votesCast: result.votesCast,
    uncastCount: result.uncastCount,
    expressedCount: result.expressedCount,
    snapshotVersion: result.snapshotVersion,
    quorumReached: result.quorumReached,
    outcome: result.outcome,
  }
}

function extractSnapshotRepresentatives(
  snapshot: Prisma.JsonValue
): BallotRepresentativeDto[] {
  if (!Array.isArray(snapshot)) return []
  const items: BallotRepresentativeDto[] = []
  for (const entry of snapshot) {
    if (
      typeof entry === "object" &&
      entry !== null &&
      "seatId" in entry &&
      "memberId" in entry
    ) {
      const e = entry as Record<string, unknown>
      items.push({
        seatId: String(e.seatId ?? ""),
        seatLabel: String(e.seatLabel ?? ""),
        memberId: String(e.memberId ?? ""),
        fullName: String(e.fullName ?? ""),
        mandateKind: (e.mandateKind as MandateKind) ?? "TITULAR",
        mandateFunction: (e.mandateFunction as MandateFunction) ?? "MEMBER",
      })
    }
  }
  return items
}

export async function findMyVoteForBallot(
  db: DbClient,
  ballotId: string,
  memberId: string | null | undefined
) {
  if (!memberId) return null

  const vote = await db.ballotVote.findFirst({
    where: {
      ballotId,
      participation: { memberId },
    },
    select: {
      choice: true,
      votedAt: true,
    },
  })

  if (!vote) return null

  return {
    choice: vote.choice,
    votedAt: vote.votedAt ? vote.votedAt.toISOString() : null,
  }
}

/* -------------------------------- Lectures ---------------------------------- */

export async function findVisibleBallots(
  db: DbClient,
  actor: Actor,
  params: {
    meetingId?: string
    state?: "OPEN" | "CLOSED"
    q?: string
    page: number
    pageSize: number
  }
): Promise<{ total: number; rows: BallotSummaryDto[] }> {
  const visibilityWhere = buildVisibilityWhere(actor)
  const filters: Prisma.BallotWhereInput[] = [
    { decision: { meeting: visibilityWhere } },
  ]

  if (params.meetingId) {
    filters.push({ meetingId: params.meetingId })
  }

  if (params.state) {
    filters.push({ state: params.state })
  }

  if (params.q) {
    filters.push({
      decision: {
        OR: [
          { reference: { contains: params.q, mode: "insensitive" } },
          { title: { contains: params.q, mode: "insensitive" } },
        ],
      },
    })
  }

  const where: Prisma.BallotWhereInput = { AND: filters }

  const total = await db.ballot.count({ where })
  if (params.page > Math.ceil(total / params.pageSize))
    return { total, rows: [] }
  const rows = await db.ballot.findMany({
    where,
    select: {
      ...ballotSelect,
      ...(actor.member?.id
        ? {
            votes: {
              where: { participation: { memberId: actor.member.id } },
              select: { choice: true, votedAt: true },
              take: 1,
            },
          }
        : {}),
    },
    orderBy: [{ openedAt: "desc" }, { id: "asc" }],
    skip: (params.page - 1) * params.pageSize,
    take: params.pageSize,
  })

  return {
    total,
    rows: rows.map((row) => {
      const ownVote =
        "votes" in row && Array.isArray(row.votes) && row.votes[0]
          ? {
              choice: row.votes[0].choice,
              votedAt: row.votes[0].votedAt
                ? row.votes[0].votedAt.toISOString()
                : null,
            }
          : null

      return {
        id: row.id,
        meetingId: row.meetingId,
        decisionId: row.decisionId,
        decisionReference: row.decision.reference,
        decisionTitle: row.decision.title,
        state: row.state,
        quorumPercent: toDecimalString(row.quorumPercent),
        majorityPercent: toDecimalString(row.majorityPercent),
        openedAt: row.openedAt ? row.openedAt.toISOString() : null,
        closedAt: row.closedAt ? row.closedAt.toISOString() : null,
        myVote: ownVote,
        outcome: row.result ? row.result.outcome : null,
      }
    }),
  }
}

export async function findVisibleBallotDetail(
  db: DbClient,
  actor: Actor,
  ballotId: string
): Promise<BallotDetailDto | null> {
  const visibilityWhere = buildVisibilityWhere(actor)

  const row = await db.ballot.findFirst({
    where: {
      id: ballotId,
      decision: { meeting: visibilityWhere },
    },
    select: {
      ...ballotSelect,
      decision: {
        select: {
          reference: true,
          title: true,
          meeting: {
            select: {
              id: true,
              status: true,
              meetingDate: true,
            },
          },
        },
      },
    },
  })

  if (!row) return null

  const myVote = await findMyVoteForBallot(db, row.id, actor.member?.id)

  let representatives: BallotRepresentativeDto[] = []
  let canVote = false
  let mySeatId: string | null = null

  if (row.state === "CLOSED" && row.result) {
    representatives = extractSnapshotRepresentatives(
      row.result.representationSnapshot
    )
  } else {
    const live = await resolveMeetingRepresentation(
      db,
      row.meetingId,
      row.decision.meeting.meetingDate
    )
    representatives = [...live.representativesBySeat.values()].map((rep) => ({
      seatId: rep.seatId,
      seatLabel: rep.seatLabel,
      memberId: rep.memberId,
      fullName: rep.fullName,
      mandateKind: rep.mandateKind,
      mandateFunction: rep.mandateFunction,
    }))

    if (
      row.state === "OPEN" &&
      row.decision.meeting.status === "IN_PROGRESS" &&
      actor.member?.id &&
      (actor.role === "PRESIDENT" ||
        actor.role === "SECRETARY" ||
        actor.role === "MEMBER")
    ) {
      const repEntry = [...live.representativesBySeat.values()].find(
        (r) => r.memberId === actor.member?.id
      )
      if (repEntry) {
        canVote = true
        mySeatId = repEntry.seatId
      }
    }
  }

  return {
    id: row.id,
    meetingId: row.meetingId,
    decisionId: row.decisionId,
    decisionReference: row.decision.reference,
    decisionTitle: row.decision.title,
    state: row.state,
    quorumPercent: toDecimalString(row.quorumPercent),
    majorityPercent: toDecimalString(row.majorityPercent),
    openedAt: row.openedAt ? row.openedAt.toISOString() : null,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    myVote,
    outcome: row.result ? row.result.outcome : null,
    canVote,
    mySeatId,
    representatives,
    result: row.result ? mapResultDto(row.result) : null,
  }
}

/* -------------------------------- Lectures & Écritures transactionnelles ---- */

export function findDecisionForBallotOpen(tx: Tx, decisionId: string) {
  return tx.decision.findUnique({
    where: { id: decisionId },
    select: {
      id: true,
      meetingId: true,
      reference: true,
      title: true,
      status: true,
      meeting: {
        select: {
          id: true,
          status: true,
          meetingDate: true,
        },
      },
      ballots: {
        select: { id: true },
        take: 1,
      },
    },
  })
}

export function findBallotForUpdate(tx: Tx, ballotId: string) {
  return tx.ballot.findUnique({
    where: { id: ballotId },
    select: {
      id: true,
      meetingId: true,
      decisionId: true,
      state: true,
      quorumPercent: true,
      majorityPercent: true,
      decision: {
        select: {
          id: true,
          reference: true,
          title: true,
          status: true,
          meeting: {
            select: {
              id: true,
              title: true,
              status: true,
              meetingDate: true,
            },
          },
        },
      },
    },
  })
}

export function insertBallot(
  tx: Tx,
  data: {
    decisionId: string
    meetingId: string
    quorumPercent?: string
    majorityPercent?: string
    openedAt: Date
  }
) {
  return tx.ballot.create({
    data: {
      decisionId: data.decisionId,
      meetingId: data.meetingId,
      state: "OPEN",
      ...(data.quorumPercent !== undefined
        ? { quorumPercent: data.quorumPercent }
        : {}),
      ...(data.majorityPercent !== undefined
        ? { majorityPercent: data.majorityPercent }
        : {}),
      openedAt: data.openedAt,
    },
    select: { id: true },
  })
}

export function updateBallotThresholdsRecord(
  tx: Tx,
  ballotId: string,
  data: {
    quorumPercent?: string
    majorityPercent?: string
  }
) {
  return tx.ballot.update({
    where: { id: ballotId },
    data: {
      ...(data.quorumPercent !== undefined
        ? { quorumPercent: data.quorumPercent }
        : {}),
      ...(data.majorityPercent !== undefined
        ? { majorityPercent: data.majorityPercent }
        : {}),
    },
    select: { id: true },
  })
}

export async function upsertBallotVote(
  tx: Tx,
  data: {
    ballotId: string
    meetingId: string
    participationId: string
    mandateId: string
    seatId: string
    choice: VoteChoice
    votedAt: Date
  }
) {
  const existing = await tx.ballotVote.findUnique({
    where: {
      ballotId_participationId: {
        ballotId: data.ballotId,
        participationId: data.participationId,
      },
    },
    select: { id: true },
  })

  if (existing) {
    return tx.ballotVote.update({
      where: { id: existing.id },
      data: {
        choice: data.choice,
        votedAt: data.votedAt,
      },
      select: { choice: true, votedAt: true },
    })
  }

  return tx.ballotVote.create({
    data: {
      ballotId: data.ballotId,
      meetingId: data.meetingId,
      participationId: data.participationId,
      mandateId: data.mandateId,
      seatId: data.seatId,
      choice: data.choice,
      votedAt: data.votedAt,
    },
    select: { choice: true, votedAt: true },
  })
}

export async function deleteOwnBallotVote(
  tx: Tx,
  ballotId: string,
  memberId: string
) {
  return tx.ballotVote.deleteMany({
    where: {
      ballotId,
      participation: { memberId },
    },
  })
}

export async function closeBallotAndPersistResult(
  tx: Tx,
  params: {
    ballotId: string
    decisionId: string
    meetingId: string
    meetingTitle: string
    decisionReference: string
    decisionTitle: string
    quorumPercent: string
    majorityPercent: string
    closedAt: Date
    actorAccountId: string
    actorDisplayName: string
    activeSeatCount: number
    participants: MeetingParticipantForBallot[]
    representatives: ResolvedSeatRepresentation[]
  }
) {
  const validParticipationIds = params.representatives.map(
    (r) => r.participationId
  )

  // Nettoyer tout vote résiduel non rattaché à un représentant valide avant le décompte
  await tx.ballotVote.deleteMany({
    where: {
      ballotId: params.ballotId,
      ...(validParticipationIds.length > 0
        ? { participationId: { notIn: validParticipationIds } }
        : {}),
    },
  })

  const validVotes = await tx.ballotVote.findMany({
    where: { ballotId: params.ballotId },
    select: { choice: true },
  })

  let forCount = 0
  let againstCount = 0
  let abstainCount = 0
  for (const v of validVotes) {
    if (v.choice === "FOR") forCount++
    else if (v.choice === "AGAINST") againstCount++
    else if (v.choice === "ABSTAIN") abstainCount++
  }

  const calc = computeBallotOutcome({
    quorumPercent: params.quorumPercent,
    majorityPercent: params.majorityPercent,
    activeSeatCount: params.activeSeatCount,
    representedSeatCount: params.representatives.length,
    forCount,
    againstCount,
    abstainCount,
  })

  const representationSnapshot: Prisma.InputJsonValue =
    params.representatives.map((r) => ({
      seatId: r.seatId,
      seatLabel: r.seatLabel,
      participationId: r.participationId,
      memberId: r.memberId,
      fullName: r.fullName,
      mandateId: r.mandateId,
      mandateKind: r.mandateKind,
      mandateFunction: r.mandateFunction,
    }))

  const presenceSnapshot: Prisma.InputJsonValue = params.participants.map(
    (p) => ({
      participationId: p.id,
      memberId: p.memberId,
      fullName: p.member.fullName,
      mandateId: p.mandateId,
      seatId: p.mandate.seatId,
      seatLabel: p.mandate.seat.label,
      mandateKind: p.mandate.kind,
      attendance: p.attendance,
      attendanceRecordedAt: p.attendanceRecordedAt
        ? p.attendanceRecordedAt.toISOString()
        : null,
    })
  )

  // 1. Insérer le résultat pendant que le scrutin est encore OPEN (contrainte SQL)
  const insertedResult = await tx.ballotResult.create({
    data: {
      ballotId: params.ballotId,
      capturedAt: params.closedAt,
      quorumPercent: params.quorumPercent,
      majorityPercent: params.majorityPercent,
      ruleVersion: BALLOT_RULE_VERSION,
      activeSeatCount: params.activeSeatCount,
      representedSeatCount: params.representatives.length,
      quorumMinSeats: calc.quorumMinSeats,
      participationPercent: calc.participationPercent,
      forCount,
      againstCount,
      abstainCount,
      votesCast: calc.votesCast,
      uncastCount: calc.uncastCount,
      expressedCount: calc.expressedCount,
      snapshotVersion: BALLOT_SNAPSHOT_VERSION,
      quorumReached: calc.quorumReached,
      outcome: calc.outcome,
      representationSnapshot,
      presenceSnapshot,
    },
    select: { id: true },
  })

  // 2. Passer le scrutin à CLOSED
  await tx.ballot.update({
    where: { id: params.ballotId },
    data: {
      state: "CLOSED",
      closedAt: params.closedAt,
    },
  })

  // 3. Mettre à jour la décision si définitive (ADOPTED / REJECTED), sinon rester PENDING
  if (calc.outcome === "ADOPTED" || calc.outcome === "REJECTED") {
    await tx.decision.update({
      where: { id: params.decisionId },
      data: {
        status: calc.outcome,
        finalSource: "BALLOT",
      },
    })

    // Émettre AVIS_DECISION aux comptes actifs des participants de la réunion
    const participantMemberIds = [
      ...new Set(params.participants.map((p) => p.memberId)),
    ]
    if (participantMemberIds.length > 0) {
      const activeAccounts = await tx.account.findMany({
        where: {
          memberId: { in: participantMemberIds },
          isActive: true,
        },
        select: { id: true },
      })

      if (activeAccounts.length > 0) {
        const outcomeLabel = calc.outcome === "ADOPTED" ? "adoptée" : "rejetée"
        await tx.notification.createMany({
          data: activeAccounts.map((acc) => ({
            recipientAccountId: acc.id,
            senderAccountId: params.actorAccountId,
            senderName: params.actorDisplayName,
            kind: "AVIS_DECISION",
            category: "DECISIONS",
            priority: "NORMALE",
            title: `Décision ${outcomeLabel} : ${params.decisionReference}`,
            preview: `La décision "${params.decisionTitle}" a été ${outcomeLabel} lors de la séance "${params.meetingTitle}".`,
            detail: `Suite à la clôture du scrutin (${params.decisionReference}), la décision "${params.decisionTitle}" est ${outcomeLabel} (Pour : ${forCount}, Contre : ${againstCount}, Abstention : ${abstainCount}).`,
            context: `${params.decisionReference} · ${params.meetingTitle}`,
            dedupeKey: `ballot-result:${insertedResult.id}:${acc.id}`,
            targetType: "DECISION",
            targetId: params.decisionId,
          })),
          skipDuplicates: true,
        })
      }
    }
  }

  return calc
}

export function insertBallotAuditEvent(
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
      entityType: "BALLOT",
      entityId: params.entityId,
      details: params.details,
    },
  })
}
