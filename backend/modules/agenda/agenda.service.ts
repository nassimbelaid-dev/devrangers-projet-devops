import { Prisma } from "@/generated/prisma/client"

import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  AgendaProposalDto,
  CreateAgendaProposalInput,
  ListAgendaProposalsQuery,
  ReorderAgendaInput,
  ReviewAgendaProposalInput,
  UpdateAgendaProposalInput,
} from "./agenda.dto"

import { prisma } from "@/lib/prisma"

import { runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { record } from "../audit/audit.service"
import { revalidateActor } from "../auth/auth.service"
import { hasCapability, requireCapability } from "../auth/permissions"
import { toFileMetadataDto } from "../files/files.dto"
import { insertStoredFile } from "../files/files.repository"
import { runWithUpload } from "../files/files.service"
import { buildVisibilityWhere } from "../meetings/meetings.repository"
import {
  deleteAgendaProposalRecord,
  findActiveAccountIdByMemberId,
  findActivePresidentAccountIds,
  findAgendaNotices,
  findApprovedProposalIdsForMeeting,
  findMeetingForAgendaLock,
  findNextApprovedSortOrder,
  findOfficialAgendaByMeeting,
  findProposalForMutation,
  findVisibleAgendaProposalById,
  findVisibleAgendaProposals,
  insertAgendaNotifications,
  insertAgendaProposal,
  reviewAgendaProposalRecord,
  updateAgendaProposalContent,
  updateApprovedProposalsOrder,
} from "./agenda.repository"

function actorDisplayName(actor: Actor): string {
  return `${actor.firstName} ${actor.lastName}`.trim()
}

function requireLinkedMemberId(actor: Actor): string {
  if (!actor.member?.id) {
    throw Errors.forbidden("Ce compte n'est rattaché à aucun membre actif")
  }
  return actor.member.id
}

async function assertMeetingAccessibleInTx(
  tx: Tx,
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

async function requireEditableAgendaProposal(
  tx: Tx,
  actor: Actor,
  proposalId: string
) {
  requireCapability(actor, "agenda.propose")
  const memberId = requireLinkedMemberId(actor)
  const proposal = await findProposalForMutation(tx, proposalId)
  if (!proposal) throw Errors.notFound("Point d'ordre du jour introuvable")
  await assertMeetingAccessibleInTx(tx, actor, proposal.meetingId)
  if (proposal.authorMemberId !== memberId) {
    throw Errors.forbidden("Seul l'auteur de la proposition peut la modifier")
  }
  if (proposal.meeting.status !== "PLANNED") {
    throw new AppError(
      409,
      "AGENDA_LOCKED",
      "La proposition est verrouillée car la réunion n'est plus planifiée"
    )
  }
  if (proposal.status === "APPROVED") {
    throw new AppError(
      409,
      "AGENDA_ALREADY_REVIEWED",
      "Une proposition déjà approuvée ne peut pas être modifiée"
    )
  }
  return proposal
}

/* -------------------------------- Lectures ---------------------------------- */

export async function getOfficialAgenda(
  actor: Actor,
  meetingId: string
): Promise<AgendaProposalDto[]> {
  requireCapability(actor, "agenda.readValidated")

  return prisma.$transaction(
    async (tx) => {
      await assertMeetingAccessibleInTx(tx, actor, meetingId)
      return findOfficialAgendaByMeeting(tx, meetingId)
    },
    { isolationLevel: "RepeatableRead" }
  )
}

export async function listAgendaProposals(
  actor: Actor,
  query: ListAgendaProposalsQuery
) {
  requireCapability(actor, "agenda.readValidated")

  const canReadAllProposals = hasCapability(actor.role, "agenda.readProposals")

  const { total, rows } = await prisma.$transaction(
    async (tx) => {
      await assertMeetingAccessibleInTx(tx, actor, query.meetingId)
      return findVisibleAgendaProposals(tx, {
        ...query,
        canReadAllProposals,
        authorMemberId: hasCapability(actor.role, "agenda.propose")
          ? actor.member?.id
          : undefined,
      })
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

export function listAgendaNotices(actor: Actor, page: number) {
  requireCapability(actor, "notifications.self")
  return prisma.$transaction(
    (tx) => findAgendaNotices(tx, actor.accountId, page),
    {
      isolationLevel: "RepeatableRead",
    }
  )
}

export async function getAgendaProposal(
  actor: Actor,
  proposalId: string
): Promise<AgendaProposalDto> {
  requireCapability(actor, "agenda.readValidated")

  const proposal = await findVisibleAgendaProposalById(
    prisma,
    actor,
    proposalId
  )

  if (!proposal) {
    throw Errors.notFound("Point d'ordre du jour introuvable")
  }

  return proposal
}

/* -------------------------------- Mutations --------------------------------- */

export async function createAgendaProposal(
  actor: Actor,
  meetingId: string,
  input: CreateAgendaProposalInput
): Promise<AgendaProposalDto> {
  requireCapability(actor, "agenda.propose")
  const authorMemberId = requireLinkedMemberId(actor)
  const occurrence = crypto.randomUUID()

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    await assertMeetingAccessibleInTx(tx, actor, meetingId)

    const meeting = await findMeetingForAgendaLock(tx, meetingId)
    if (!meeting) {
      throw Errors.notFound("Réunion introuvable")
    }

    if (meeting.status !== "PLANNED") {
      throw new AppError(
        409,
        "AGENDA_LOCKED",
        "L'ordre du jour est verrouillé car la réunion n'est plus planifiée"
      )
    }

    const created = await insertAgendaProposal(tx, {
      meetingId,
      authorMemberId,
      title: input.title,
      description: input.description ?? "",
    })

    await record(tx, {
      entityType: "AGENDA",
      actorAccountId: actor.accountId,
      operation: "AGENDA_PROPOSAL_CREATED",
      entityId: created.id,
      details: {
        meetingId,
      },
    })

    const presidentIds = await findActivePresidentAccountIds(tx)
    const recipients = presidentIds.filter((id) => id !== actor.accountId)

    await insertAgendaNotifications(tx, {
      recipientAccountIds: recipients,
      senderAccountId: actor.accountId,
      senderName: actorDisplayName(actor),
      kind: "PROPOSITION_AGENDA",
      title: `Nouvelle proposition d'ordre du jour : ${created.title}`,
      preview: `${actorDisplayName(actor)} a proposé un point pour « ${meeting.title} »`,
      detail: `Proposition « ${created.title} » soumise pour la réunion « ${meeting.title} ».`,
      context: meeting.title,
      dedupePrefix: `agenda-proposal:${occurrence}:created`,
      proposalId: created.id,
    })

    return created
  })
}

export async function updateAgendaProposal(
  actor: Actor,
  proposalId: string,
  input: UpdateAgendaProposalInput
): Promise<AgendaProposalDto> {
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    const proposal = await requireEditableAgendaProposal(
      tx,
      current,
      proposalId
    )

    const updated = await updateAgendaProposalContent(tx, proposalId, {
      title: input.title,
      description: input.description,
    })

    const fields = (["title", "description"] as const).filter(
      (field) => updated[field] !== proposal[field]
    )
    if (fields.length > 0) {
      await record(tx, {
        entityType: "AGENDA",
        actorAccountId: current.accountId,
        operation: "AGENDA_PROPOSAL_UPDATED",
        entityId: proposalId,
        details: { meetingId: proposal.meetingId, fields },
      })
    }

    return updated
  })
}

const MAX_AGENDA_ATTACHMENTS = 5

export function addAgendaAttachment(
  actor: Actor,
  proposalId: string,
  file: File
) {
  requireCapability(actor, "agenda.propose")
  return runWithUpload(file, async (tx, staged) => {
    const current = await revalidateActor(tx, actor)
    const proposal = await requireEditableAgendaProposal(
      tx,
      current,
      proposalId
    )
    if (proposal._count.attachments >= MAX_AGENDA_ATTACHMENTS) {
      throw new AppError(
        409,
        "AGENDA_ATTACHMENT_LIMIT",
        "Une proposition peut avoir au plus cinq pièces jointes."
      )
    }
    await staged.promote()
    const attachment = await insertStoredFile(tx, staged.metadata, {
      agendaProposalId: proposalId,
    })
    await record(tx, {
      entityType: "AGENDA",
      actorAccountId: current.accountId,
      operation: "AGENDA_ATTACHMENT_ADDED",
      entityId: proposalId,
      details: { meetingId: proposal.meetingId, fileId: attachment.id },
    })
    return toFileMetadataDto(attachment)
  })
}

export async function reviewAgendaProposal(
  actor: Actor,
  proposalId: string,
  input: ReviewAgendaProposalInput
): Promise<AgendaProposalDto> {
  requireCapability(actor, "agenda.review")
  const reviewerMemberId = requireLinkedMemberId(actor)

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    const proposal = await findProposalForMutation(tx, proposalId)
    if (!proposal) {
      throw Errors.notFound("Point d'ordre du jour introuvable")
    }

    await assertMeetingAccessibleInTx(tx, actor, proposal.meetingId)

    if (proposal.meeting.status !== "PLANNED") {
      throw new AppError(
        409,
        "AGENDA_LOCKED",
        "La revue est impossible car la réunion n'est plus planifiée"
      )
    }

    if (proposal.status !== "PROPOSED") {
      throw new AppError(
        409,
        "AGENDA_ALREADY_REVIEWED",
        "Cette proposition a déjà fait l'objet d'une décision"
      )
    }

    const now = new Date()
    const isApproved = input.decision === "APPROVED"
    const sortOrder = isApproved
      ? await findNextApprovedSortOrder(tx, proposal.meetingId)
      : null
    const reviewNote = isApproved ? null : input.reviewNote

    const reviewed = await reviewAgendaProposalRecord(tx, proposalId, {
      status: input.decision,
      reviewerMemberId,
      reviewedAt: now,
      sortOrder,
      reviewNote,
    })

    await record(tx, {
      entityType: "AGENDA",
      actorAccountId: actor.accountId,
      operation: isApproved
        ? "AGENDA_PROPOSAL_APPROVED"
        : "AGENDA_PROPOSAL_REJECTED",
      entityId: proposalId,
      details: {
        meetingId: proposal.meetingId,
        decision: input.decision,
        ...(sortOrder !== null ? { sortOrder } : {}),
      },
    })

    const authorAccountId = await findActiveAccountIdByMemberId(
      tx,
      proposal.authorMemberId
    )
    if (authorAccountId && authorAccountId !== actor.accountId) {
      await insertAgendaNotifications(tx, {
        recipientAccountIds: [authorAccountId],
        senderAccountId: actor.accountId,
        senderName: actorDisplayName(actor),
        kind: "REVUE_AGENDA",
        priority: isApproved ? "NORMALE" : "IMPORTANTE",
        title: isApproved
          ? `Point inscrit à l'ordre du jour : ${reviewed.title}`
          : `Proposition rejetée : ${reviewed.title}`,
        preview: isApproved
          ? `Votre proposition a été approuvée pour « ${proposal.meeting.title} »`
          : `Votre proposition a été rejetée : ${reviewNote}`,
        detail: isApproved
          ? `La proposition « ${reviewed.title} » a été approuvée (rang ${sortOrder}) pour la réunion « ${proposal.meeting.title} ».`
          : `La proposition « ${reviewed.title} » a été rejetée pour la réunion « ${proposal.meeting.title} ». Motif : ${reviewNote}`,
        context: proposal.meeting.title,
        dedupePrefix: `agenda-proposal:${proposalId}:reviewed`,
        proposalId,
      })
    }

    return reviewed
  })
}

export async function reorderOfficialAgenda(
  actor: Actor,
  meetingId: string,
  input: ReorderAgendaInput
): Promise<AgendaProposalDto[]> {
  requireCapability(actor, "agenda.review")
  requireLinkedMemberId(actor)

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    await assertMeetingAccessibleInTx(tx, actor, meetingId)

    const meeting = await findMeetingForAgendaLock(tx, meetingId)
    if (!meeting) {
      throw Errors.notFound("Réunion introuvable")
    }

    if (meeting.status !== "PLANNED") {
      throw new AppError(
        409,
        "AGENDA_LOCKED",
        "L'ordre du jour est verrouillé car la réunion n'est plus planifiée"
      )
    }

    const approvedRows = await findApprovedProposalIdsForMeeting(tx, meetingId)
    const approvedOrder = new Map(
      approvedRows.map((row) => [row.id, row.sortOrder])
    )

    if (
      approvedOrder.size !== input.proposalIds.length ||
      input.proposalIds.some((id) => !approvedOrder.has(id))
    ) {
      throw new AppError(
        409,
        "AGENDA_ORDER_CONFLICT",
        "La liste doit correspondre exactement à l'ensemble des points approuvés de cette réunion"
      )
    }

    await updateApprovedProposalsOrder(tx, meetingId, input.proposalIds)

    if (
      input.proposalIds.some((id, index) => approvedOrder.get(id) !== index + 1)
    ) {
      await record(tx, {
        entityType: "AGENDA",
        actorAccountId: actor.accountId,
        operation: "AGENDA_REORDERED",
        entityId: meetingId,
        details: { meetingId, proposalCount: input.proposalIds.length },
      })
    }

    return findOfficialAgendaByMeeting(tx, meetingId)
  })
}

export async function deleteAgendaProposal(
  actor: Actor,
  proposalId: string
): Promise<void> {
  requireCapability(actor, "agenda.propose")
  const actorMemberId = requireLinkedMemberId(actor)

  await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    const proposal = await findProposalForMutation(tx, proposalId)
    if (!proposal) {
      throw Errors.notFound("Point d'ordre du jour introuvable")
    }

    await assertMeetingAccessibleInTx(tx, actor, proposal.meetingId)

    if (proposal.authorMemberId !== actorMemberId) {
      throw Errors.forbidden("Seul l'auteur de la proposition peut la retirer")
    }

    if (proposal.meeting.status !== "PLANNED") {
      throw new AppError(
        409,
        "AGENDA_LOCKED",
        "La proposition ne peut plus être retirée car la réunion n'est plus planifiée"
      )
    }

    if (proposal.status !== "PROPOSED" && proposal.status !== "REJECTED") {
      throw new AppError(
        409,
        "AGENDA_ALREADY_REVIEWED",
        "Un point déjà approuvé ne peut pas être retiré"
      )
    }

    if (proposal._count.decisions > 0 || proposal._count.attachments > 0) {
      throw new AppError(
        409,
        "AGENDA_PROPOSAL_REFERENCED",
        "Cette proposition est référencée par d'autres données métier et ne peut pas être retirée"
      )
    }

    try {
      await deleteAgendaProposalRecord(tx, proposalId)
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        throw new AppError(
          409,
          "AGENDA_PROPOSAL_REFERENCED",
          "Cette proposition est référencée par d'autres données métier et ne peut pas être retirée"
        )
      }
      throw error
    }

    await record(tx, {
      entityType: "AGENDA",
      actorAccountId: actor.accountId,
      operation: "AGENDA_PROPOSAL_DELETED",
      entityId: proposalId,
      details: {
        meetingId: proposal.meetingId,
      },
    })
  })
}
