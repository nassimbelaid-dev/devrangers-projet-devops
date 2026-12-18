import { Prisma } from "@/generated/prisma/client"

import type { Actor } from "../auth/auth.dto"
import type {
  BallotDetailDto,
  BallotSummaryDto,
  CastVoteInput,
  ListBallotsQuery,
  MyBallotVoteDto,
  OpenBallotInput,
  UpdateBallotThresholdsInput,
} from "./ballots.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { buildVisibilityWhere } from "../meetings/meetings.repository"
import {
  closeBallotAndPersistResult,
  deleteOwnBallotVote,
  findBallotForUpdate,
  findDecisionForBallotOpen,
  findVisibleBallotDetail,
  findVisibleBallots,
  insertBallot,
  insertBallotAuditEvent,
  resolveMeetingRepresentation,
  updateBallotThresholdsRecord,
  upsertBallotVote,
} from "./ballots.repository"

const BallotErrors = {
  alreadyExists: () =>
    new AppError(
      409,
      "BALLOT_ALREADY_EXISTS",
      "Un scrutin existe déjà pour cette décision"
    ),

  alreadyClosed: () =>
    new AppError(
      409,
      "BALLOT_ALREADY_CLOSED",
      "Ce scrutin est déjà clôturé et ne peut plus être modifié"
    ),

  meetingNotInProgress: () =>
    new AppError(
      409,
      "BALLOT_MEETING_STATE_CONFLICT",
      "Cette opération n'est autorisée que pendant une séance en cours"
    ),

  decisionNotPending: () =>
    new AppError(
      409,
      "BALLOT_DECISION_STATE_CONFLICT",
      "Un scrutin ne peut être ouvert que pour une décision en attente"
    ),

  notEligibleToVote: (message: string) =>
    new AppError(403, "BALLOT_VOTE_FORBIDDEN", message),
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
}

function senderDisplayName(actor: Actor): string {
  return `${actor.firstName} ${actor.lastName}`.trim() || actor.email
}

/* -------------------------------- Lectures ---------------------------------- */

export async function listBallots(
  actor: Actor,
  query: ListBallotsQuery
): Promise<{
  data: BallotSummaryDto[]
  page: { number: number; size: number; total: number }
}> {
  return readDb.$transaction(
    async (tx) => {
      if (query.meetingId) {
        const visibilityWhere = buildVisibilityWhere(actor)
        const meeting = await tx.meeting.findFirst({
          where: { AND: [{ id: query.meetingId }, visibilityWhere] },
          select: { id: true },
        })
        if (!meeting) {
          throw Errors.notFound("Réunion introuvable")
        }
      }

      const { total, rows } = await findVisibleBallots(tx, actor, {
        meetingId: query.meetingId,
        state: query.state,
        outcome: query.outcome,
        q: query.q,
        page: query.page,
        pageSize: query.pageSize,
      })

      return {
        data: rows,
        page: {
          number: query.page,
          size: query.pageSize,
          total,
        },
      }
    },
    { isolationLevel: "RepeatableRead" }
  )
}

export async function getBallot(
  actor: Actor,
  ballotId: string
): Promise<BallotDetailDto> {
  const detail = await readDb.$transaction(
    (tx) => findVisibleBallotDetail(tx, actor, ballotId),
    { isolationLevel: "RepeatableRead" }
  )
  if (!detail) {
    throw Errors.notFound("Scrutin introuvable")
  }
  return detail
}

/* -------------------------------- Ouverture & Seuils ------------------------ */

export async function openBallot(
  actor: Actor,
  decisionId: string,
  input: OpenBallotInput
): Promise<BallotDetailDto> {
  requireCapability(actor, "decisions.manage")

  const ballotId = await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "decisions.manage")

    const decision = await findDecisionForBallotOpen(tx, decisionId)
    if (!decision) {
      throw Errors.notFound("Décision introuvable")
    }

    const visibilityWhere = buildVisibilityWhere(freshActor)
    const visible = await tx.meeting.findFirst({
      where: { AND: [{ id: decision.meetingId }, visibilityWhere] },
      select: { id: true },
    })
    if (!visible) {
      throw Errors.notFound("Décision introuvable")
    }

    if (decision.ballots.length > 0) {
      throw BallotErrors.alreadyExists()
    }

    if (decision.meeting.status !== "IN_PROGRESS") {
      throw BallotErrors.meetingNotInProgress()
    }

    if (decision.status !== "PENDING") {
      throw BallotErrors.decisionNotPending()
    }

    const now = new Date()
    let created: { id: string }
    try {
      created = await insertBallot(tx, {
        decisionId,
        meetingId: decision.meetingId,
        quorumPercent: input.quorumPercent,
        majorityPercent: input.majorityPercent,
        openedAt: now,
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw BallotErrors.alreadyExists()
      }
      throw error
    }

    await insertBallotAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "BALLOT_OPENED",
      entityId: created.id,
      details: {
        decisionId,
        meetingId: decision.meetingId,
        quorumPercent: input.quorumPercent ?? "60.00",
        majorityPercent: input.majorityPercent ?? "50.00",
      },
    })

    return created.id
  })

  return getBallot(actor, ballotId)
}

export async function updateBallotThresholds(
  actor: Actor,
  ballotId: string,
  input: UpdateBallotThresholdsInput
): Promise<BallotDetailDto> {
  requireCapability(actor, "decisions.manage")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "decisions.manage")

    const ballot = await findBallotForUpdate(tx, ballotId)
    if (!ballot) {
      throw Errors.notFound("Scrutin introuvable")
    }

    const visibilityWhere = buildVisibilityWhere(freshActor)
    const visible = await tx.meeting.findFirst({
      where: { AND: [{ id: ballot.meetingId }, visibilityWhere] },
      select: { id: true },
    })
    if (!visible) {
      throw Errors.notFound("Scrutin introuvable")
    }

    if (ballot.state !== "OPEN") {
      throw BallotErrors.alreadyClosed()
    }

    if (ballot.decision.meeting.status !== "IN_PROGRESS") {
      throw BallotErrors.meetingNotInProgress()
    }

    await updateBallotThresholdsRecord(tx, ballotId, {
      quorumPercent: input.quorumPercent,
      majorityPercent: input.majorityPercent,
    })

    await insertBallotAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "BALLOT_THRESHOLDS_UPDATED",
      entityId: ballotId,
      details: {
        ...(input.quorumPercent !== undefined
          ? { quorumPercent: input.quorumPercent }
          : {}),
        ...(input.majorityPercent !== undefined
          ? { majorityPercent: input.majorityPercent }
          : {}),
      },
    })
  })

  return getBallot(actor, ballotId)
}

/* -------------------------------- Bulletin personnel (my-vote) -------------- */

export async function castMyVote(
  actor: Actor,
  ballotId: string,
  input: CastVoteInput
): Promise<MyBallotVoteDto> {
  requireCapability(actor, "ballots.vote")

  return runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "ballots.vote")

    const ballot = await findBallotForUpdate(tx, ballotId)
    if (!ballot) {
      throw Errors.notFound("Scrutin introuvable")
    }

    const visibilityWhere = buildVisibilityWhere(freshActor)
    const visible = await tx.meeting.findFirst({
      where: { AND: [{ id: ballot.meetingId }, visibilityWhere] },
      select: { id: true },
    })
    if (!visible) {
      throw Errors.notFound("Scrutin introuvable")
    }

    if (!freshActor.member?.id) {
      throw BallotErrors.notEligibleToVote(
        "Aucun membre du comité n'est rattaché à votre compte"
      )
    }

    if (ballot.state !== "OPEN") {
      throw BallotErrors.alreadyClosed()
    }

    if (ballot.decision.meeting.status !== "IN_PROGRESS") {
      throw BallotErrors.meetingNotInProgress()
    }

    const { representativesBySeat } = await resolveMeetingRepresentation(
      tx,
      ballot.meetingId,
      ballot.decision.meeting.meetingDate
    )

    const representation = [...representativesBySeat.values()].find(
      (r) => r.memberId === freshActor.member?.id
    )

    if (!representation) {
      throw BallotErrors.notEligibleToVote(
        "Vous ne représentez pas un siège actif avec présence confirmée pour ce scrutin"
      )
    }

    const now = new Date()
    const saved = await upsertBallotVote(tx, {
      ballotId,
      meetingId: ballot.meetingId,
      participationId: representation.participationId,
      mandateId: representation.mandateId,
      seatId: representation.seatId,
      choice: input.choice,
      votedAt: now,
    })

    // L'audit ne contient jamais le choix individuel (confidentialité du scrutin)
    await insertBallotAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "BALLOT_VOTE_RECORDED",
      entityId: ballotId,
      details: {
        seatId: representation.seatId,
      },
    })

    return {
      choice: saved.choice,
      votedAt: saved.votedAt ? saved.votedAt.toISOString() : null,
    }
  })
}

export async function retractMyVote(
  actor: Actor,
  ballotId: string
): Promise<void> {
  requireCapability(actor, "ballots.vote")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "ballots.vote")

    const ballot = await findBallotForUpdate(tx, ballotId)
    if (!ballot) {
      throw Errors.notFound("Scrutin introuvable")
    }

    const visibilityWhere = buildVisibilityWhere(freshActor)
    const visible = await tx.meeting.findFirst({
      where: { AND: [{ id: ballot.meetingId }, visibilityWhere] },
      select: { id: true },
    })
    if (!visible) {
      throw Errors.notFound("Scrutin introuvable")
    }

    if (!freshActor.member?.id) {
      throw BallotErrors.notEligibleToVote(
        "Aucun membre du comité n'est rattaché à votre compte"
      )
    }

    if (ballot.state !== "OPEN") {
      throw BallotErrors.alreadyClosed()
    }

    if (ballot.decision.meeting.status !== "IN_PROGRESS") {
      throw BallotErrors.meetingNotInProgress()
    }

    const { representativesBySeat } = await resolveMeetingRepresentation(
      tx,
      ballot.meetingId,
      ballot.decision.meeting.meetingDate
    )

    const representation = [...representativesBySeat.values()].find(
      (r) => r.memberId === freshActor.member?.id
    )

    if (!representation) {
      throw BallotErrors.notEligibleToVote(
        "Vous n'êtes pas habilité à voter sur ce scrutin"
      )
    }

    const deleted = await deleteOwnBallotVote(
      tx,
      ballotId,
      freshActor.member.id
    )

    if (deleted.count > 0) {
      await insertBallotAuditEvent(tx, {
        actorAccountId: freshActor.accountId,
        operation: "BALLOT_VOTE_RETRACTED",
        entityId: ballotId,
        details: {
          seatId: representation.seatId,
        },
      })
    }
  })
}

/* -------------------------------- Clôture ----------------------------------- */

export async function closeBallot(
  actor: Actor,
  ballotId: string
): Promise<BallotDetailDto> {
  requireCapability(actor, "decisions.manage")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "decisions.manage")

    const ballot = await findBallotForUpdate(tx, ballotId)
    if (!ballot) {
      throw Errors.notFound("Scrutin introuvable")
    }

    const visibilityWhere = buildVisibilityWhere(freshActor)
    const visible = await tx.meeting.findFirst({
      where: { AND: [{ id: ballot.meetingId }, visibilityWhere] },
      select: { id: true },
    })
    if (!visible) {
      throw Errors.notFound("Scrutin introuvable")
    }

    if (ballot.state !== "OPEN") {
      throw BallotErrors.alreadyClosed()
    }

    if (ballot.decision.meeting.status !== "IN_PROGRESS") {
      throw BallotErrors.meetingNotInProgress()
    }

    const { activeSeatCount, participants, representativesBySeat } =
      await resolveMeetingRepresentation(
        tx,
        ballot.meetingId,
        ballot.decision.meeting.meetingDate
      )

    const now = new Date()
    const quorumPercent = Number(ballot.quorumPercent).toFixed(2)
    const majorityPercent = Number(ballot.majorityPercent).toFixed(2)

    const calc = await closeBallotAndPersistResult(tx, {
      ballotId,
      decisionId: ballot.decisionId,
      meetingId: ballot.meetingId,
      meetingTitle: ballot.decision.meeting.title,
      decisionReference: ballot.decision.reference,
      decisionTitle: ballot.decision.title,
      quorumPercent,
      majorityPercent,
      closedAt: now,
      actorAccountId: freshActor.accountId,
      actorDisplayName: senderDisplayName(freshActor),
      activeSeatCount,
      participants,
      representatives: [...representativesBySeat.values()],
    })

    await insertBallotAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "BALLOT_CLOSED",
      entityId: ballotId,
      details: {
        decisionId: ballot.decisionId,
        outcome: calc.outcome,
        quorumReached: calc.quorumReached,
        votesCast: calc.votesCast,
      },
    })
  })

  return getBallot(actor, ballotId)
}
