import { Prisma } from "@/generated/prisma/client"

import type { Actor } from "../auth/auth.dto"
import type {
  AdoptedDecisionContractDto,
  CreateDecisionInput,
  DecisionDto,
  ListDecisionsQuery,
} from "./decisions.dto"

import { prisma } from "@/lib/prisma"

import { runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { buildVisibilityWhere } from "../meetings/meetings.repository"
import {
  allocateNextDecisionReference,
  findAgendaProposalForDecision,
  findDecisionNotices,
  findMeetingForDecisionLock,
  findVisibleAdoptedDecisionForAction,
  findVisibleDecisionById,
  findVisibleDecisions,
  insertDecisionAuditEvent,
  insertDecisionRecord,
} from "./decisions.repository"

async function assertMeetingAccessibleInTx(
  tx: Parameters<Parameters<typeof runInCommitteeTransaction>[0]>[0],
  actor: Actor,
  meetingId: string
) {
  const visibilityWhere = buildVisibilityWhere(actor)
  const visible = await tx.meeting.findFirst({
    where: {
      AND: [{ id: meetingId }, visibilityWhere],
    },
    select: { id: true },
  })
  if (!visible) {
    throw Errors.notFound("Réunion introuvable")
  }
}

function isReferenceUniqueConflict(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false
  }
  const target = error.meta?.target
  if (Array.isArray(target)) {
    return target.includes("reference")
  }
  if (typeof target === "string") {
    return target.includes("reference")
  }
  return true
}

/* -------------------------------- Lectures ---------------------------------- */

export async function listDecisions(actor: Actor, query: ListDecisionsQuery) {
  const { total, rows } = await prisma.$transaction(
    async (tx) => {
      if (query.meetingId)
        await assertMeetingAccessibleInTx(tx, actor, query.meetingId)
      return findVisibleDecisions(tx, actor, query)
    },
    { isolationLevel: "RepeatableRead" }
  )

  return {
    data: rows,
    page: {
      number: query.page,
      size: query.pageSize,
      total,
    },
  }
}

export function listDecisionNotices(actor: Actor, page: number) {
  requireCapability(actor, "notifications.self")
  return prisma.$transaction(
    (tx) => findDecisionNotices(tx, actor.accountId, page),
    {
      isolationLevel: "RepeatableRead",
    }
  )
}

export async function getDecision(
  actor: Actor,
  decisionId: string
): Promise<DecisionDto> {
  const decision = await findVisibleDecisionById(prisma, actor, decisionId)
  if (!decision) {
    throw Errors.notFound("Décision introuvable")
  }
  return decision
}

/**
 * Contrat partagé avec le module Actions : vérifie qu'une décision est visible
 * et adoptée (status === ADOPTED) avant de lui rattacher une action.
 */
export async function requireAdoptedDecisionForAction(
  actor: Actor,
  decisionId: string
): Promise<AdoptedDecisionContractDto> {
  const decision = await findVisibleAdoptedDecisionForAction(
    prisma,
    actor,
    decisionId
  )
  if (!decision) {
    throw Errors.notFound("Décision adoptée introuvable ou non éligible")
  }
  return decision
}

/* -------------------------------- Mutations --------------------------------- */

export async function createDecision(
  actor: Actor,
  meetingId: string,
  input: CreateDecisionInput
): Promise<DecisionDto> {
  requireCapability(actor, "decisions.manage")

  return runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "decisions.manage")
    await assertMeetingAccessibleInTx(tx, freshActor, meetingId)

    const meeting = await findMeetingForDecisionLock(tx, meetingId)
    if (!meeting) {
      throw Errors.notFound("Réunion introuvable")
    }

    if (meeting.status !== "IN_PROGRESS") {
      throw new AppError(
        409,
        "DECISION_MEETING_STATE_CONFLICT",
        "Une décision ne peut être créée que pendant une réunion en cours"
      )
    }

    const agendaProposalId = input.agendaProposalId ?? null
    if (agendaProposalId !== null) {
      const proposal = await findAgendaProposalForDecision(tx, agendaProposalId)
      if (!proposal) {
        throw Errors.notFound("Point d'ordre du jour introuvable")
      }

      if (proposal.meetingId !== meetingId) {
        const visibilityWhere = buildVisibilityWhere(freshActor)
        const proposalMeetingVisible = await tx.meeting.findFirst({
          where: {
            AND: [{ id: proposal.meetingId }, visibilityWhere],
          },
          select: { id: true },
        })
        if (!proposalMeetingVisible) {
          throw Errors.notFound("Point d'ordre du jour introuvable")
        }

        throw new AppError(
          422,
          "DECISION_AGENDA_MISMATCH",
          "Le point d'ordre du jour sélectionné n'appartient pas à cette réunion"
        )
      }
      if (proposal.status !== "APPROVED") {
        throw new AppError(
          422,
          "DECISION_AGENDA_NOT_APPROVED",
          "Le point d'ordre du jour doit être validé."
        )
      }
    }

    const year = meeting.meetingDate.getUTCFullYear()
    const reference = await allocateNextDecisionReference(tx, year)

    let created: DecisionDto
    try {
      created = await insertDecisionRecord(tx, {
        meetingId,
        agendaProposalId,
        reference,
        title: input.title,
        description: input.description ?? "",
        decisionDate: meeting.meetingDate,
      })
    } catch (error) {
      if (isReferenceUniqueConflict(error)) {
        throw new AppError(
          409,
          "DECISION_REFERENCE_CONFLICT",
          "La référence de décision générée est déjà utilisée"
        )
      }
      throw error
    }

    await insertDecisionAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "DECISION_CREATED",
      entityId: created.id,
      details: {
        meetingId,
        reference: created.reference,
        title: created.title,
        ...(agendaProposalId !== null ? { agendaProposalId } : {}),
      },
    })

    return created
  })
}
