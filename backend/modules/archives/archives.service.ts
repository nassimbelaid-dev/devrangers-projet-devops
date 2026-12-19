import type { Actor } from "../auth/auth.dto"
import type { ArchiveEntryDto, ListArchivesQuery } from "./archives.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { record } from "../audit/audit.service"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { buildDocumentVisibilityWhere } from "../documents/documents.access"
import { buildVisibilityWhere } from "../meetings/meetings.repository"
import { findVisibleArchives } from "./archives.repository"

function actorDisplayName(actor: Actor): string {
  return `${actor.firstName} ${actor.lastName}`.trim() || actor.email
}

export async function listArchives(
  actor: Actor,
  query: ListArchivesQuery
): Promise<{
  data: ArchiveEntryDto[]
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
        if (!meeting) throw Errors.notFound("Réunion introuvable")
      }

      const { total, rows } = await findVisibleArchives(tx, actor, query)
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

export async function archiveDecision(actor: Actor, decisionId: string) {
  requireCapability(actor, "archives.archive")

  return runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "archives.archive")

    const decision = await tx.decision.findFirst({
      where: { id: decisionId, meeting: buildVisibilityWhere(freshActor) },
      select: {
        id: true,
        reference: true,
        title: true,
        status: true,
        archivedAt: true,
        meeting: { select: { status: true } },
      },
    })
    if (!decision) throw Errors.notFound("Décision introuvable")

    if (
      decision.archivedAt !== null ||
      (decision.status !== "ADOPTED" && decision.status !== "REJECTED") ||
      (decision.meeting.status !== "CLOSED" &&
        decision.meeting.status !== "MINUTES_SIGNED")
    ) {
      throw new AppError(
        409,
        "ARCHIVE_NOT_ELIGIBLE",
        "Cette décision n'est pas éligible à l'archivage"
      )
    }

    const now = new Date()
    const updated = await tx.decision.update({
      where: { id: decisionId },
      data: {
        archivedAt: now,
        archivedByAccountId: freshActor.accountId,
        archivedByName: actorDisplayName(freshActor),
      },
      select: {
        id: true,
        meetingId: true,
        reference: true,
        title: true,
        status: true,
        archivedAt: true,
        archivedByName: true,
      },
    })

    await record(tx, {
        actorAccountId: freshActor.accountId,
        operation: "DECISION_ARCHIVED",
        entityType: "DECISION",
        entityId: decisionId,
    })

    return {
      ...updated,
      archivedAt: updated.archivedAt ? updated.archivedAt.toISOString() : null,
    }
  })
}

export async function archiveDocument(actor: Actor, documentId: string) {
  requireCapability(actor, "archives.archive")

  return runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "archives.archive")

    const document = await tx.document.findFirst({
      where: { AND: [{ id: documentId }, buildDocumentVisibilityWhere(freshActor)] },
      select: {
        id: true,
        reference: true,
        title: true,
        status: true,
        meeting: { select: { status: true } },
      },
    })
    if (!document) throw Errors.notFound("Document introuvable")

    if (
      document.status !== "APPROVED" ||
      document.meeting?.status === "IN_PROGRESS"
    ) {
      throw new AppError(
        409,
        "ARCHIVE_NOT_ELIGIBLE",
        "Ce document n'est pas éligible à l'archivage"
      )
    }

    const now = new Date()
    const updated = await tx.document.update({
      where: { id: documentId },
      data: {
        status: "ARCHIVED",
        archivedAt: now,
        updatedAt: now,
        archivedByAccountId: freshActor.accountId,
        archivedByName: actorDisplayName(freshActor),
      },
      select: {
        id: true,
        meetingId: true,
        reference: true,
        title: true,
        status: true,
        archivedAt: true,
        archivedByName: true,
      },
    })

    await record(tx, {
        actorAccountId: freshActor.accountId,
        operation: "DOCUMENT_ARCHIVED",
        entityType: "DOCUMENT",
        entityId: documentId,
    })

    return {
      ...updated,
      archivedAt: updated.archivedAt ? updated.archivedAt.toISOString() : null,
    }
  })
}
