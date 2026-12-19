import { Prisma } from "@/generated/prisma/client"

import type { Actor } from "../auth/auth.dto"
import type {
  CreateMinutesInput,
  ListMinutesQuery,
  MinutesDetailDto,
  MinutesSummaryDto,
  ReturnMinutesInput,
  SignMinutesInput,
  UpdateMinutesInput,
} from "./minutes.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { buildVisibilityWhere } from "../meetings/meetings.repository"
import {
  MINUTES_SNAPSHOT_VERSION,
  allocateNextMinutesReference,
  buildOfficialMinutesSnapshot,
  findMinutesForUpdate,
  findVisibleMinutesById,
  findVisibleMinutesList,
  insertMinutesAuditEvent,
  insertMinutesNotifications,
} from "./minutes.repository"

const MinutesErrors = {
  alreadyExists: () =>
    new AppError(
      409,
      "MINUTES_ALREADY_EXISTS",
      "Un procès-verbal existe déjà pour cette réunion"
    ),

  stateConflict: (message: string) =>
    new AppError(409, "MINUTES_STATE_CONFLICT", message),

  versionConflict: () =>
    new AppError(
      409,
      "MINUTES_VERSION_CONFLICT",
      "La version du procès-verbal ne correspond plus à la dernière version soumise"
    ),

  archiveNotEligible: (message: string) =>
    new AppError(409, "ARCHIVE_NOT_ELIGIBLE", message),

  submissionRequirements: (message: string) =>
    new AppError(422, "MINUTES_SUBMISSION_REQUIREMENTS", message),
}

function actorDisplayName(actor: Actor): string {
  return `${actor.firstName} ${actor.lastName}`.trim() || actor.email
}

/* -------------------------------- Lectures ---------------------------------- */

export async function listMinutes(
  actor: Actor,
  query: ListMinutesQuery
): Promise<{
  data: MinutesSummaryDto[]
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

      const { total, rows } = await findVisibleMinutesList(tx, actor, query)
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

export async function getMinutes(
  actor: Actor,
  id: string
): Promise<MinutesDetailDto> {
  const detail = await readDb.$transaction(
    (tx) => findVisibleMinutesById(tx, actor, id),
    { isolationLevel: "RepeatableRead" }
  )
  if (!detail) throw Errors.notFound("Procès-verbal introuvable")
  return detail
}

/* -------------------------------- Création & Édition ------------------------ */

export async function createMinutes(
  actor: Actor,
  meetingId: string,
  input: CreateMinutesInput
): Promise<MinutesDetailDto> {
  requireCapability(actor, "minutes.draft")

  const minutesId = await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "minutes.draft")

    const meeting = await tx.meeting.findUnique({
      where: { id: meetingId },
      select: {
        id: true,
        status: true,
        meetingDate: true,
        minutes: { select: { id: true } },
      },
    })
    if (!meeting) throw Errors.notFound("Réunion introuvable")

    if (meeting.minutes) {
      throw MinutesErrors.alreadyExists()
    }

    if (meeting.status !== "IN_PROGRESS" && meeting.status !== "CLOSED") {
      throw MinutesErrors.stateConflict(
        "Un procès-verbal ne peut être créé que pour une réunion en cours ou clôturée"
      )
    }

    const reference = await allocateNextMinutesReference(
      tx,
      meeting.meetingDate.getUTCFullYear()
    )

    let created: { id: string }
    try {
      created = await tx.meetingMinutes.create({
        data: {
          meetingId,
          reference,
          summary: input.summary ?? "",
          nextSteps: input.nextSteps ?? "",
          status: "DRAFT",
          version: 1,
          updatedAt: new Date(),
          secretaryAccountId: freshActor.accountId,
          secretaryName: actorDisplayName(freshActor),
        },
        select: { id: true },
      })
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        throw MinutesErrors.alreadyExists()
      }
      throw err
    }

    await insertMinutesAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "MINUTES_CREATED",
      entityId: created.id,
      details: { status: "DRAFT", version: 1 },
    })

    return created.id
  })

  return getMinutes(actor, minutesId)
}

export async function updateMinutes(
  actor: Actor,
  id: string,
  input: UpdateMinutesInput
): Promise<MinutesDetailDto> {
  requireCapability(actor, "minutes.draft")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "minutes.draft")

    const minutes = await findMinutesForUpdate(tx, id)
    if (!minutes) throw Errors.notFound("Procès-verbal introuvable")

    if (minutes.status !== "DRAFT") {
      throw MinutesErrors.stateConflict(
        "Seul un procès-verbal au statut DRAFT peut être modifié"
      )
    }

    await tx.meetingMinutes.update({
      where: { id },
      data: {
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.nextSteps !== undefined
          ? { nextSteps: input.nextSteps }
          : {}),
        updatedAt: new Date(),
      },
    })

    await insertMinutesAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "MINUTES_UPDATED",
      entityId: id,
      details: { status: "DRAFT", version: minutes.version },
    })
  })

  return getMinutes(actor, id)
}

/* -------------------------------- Soumission -------------------------------- */

export async function submitMinutes(
  actor: Actor,
  id: string
): Promise<MinutesDetailDto> {
  requireCapability(actor, "minutes.draft")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "minutes.draft")

    const minutes = await findMinutesForUpdate(tx, id)
    if (!minutes) throw Errors.notFound("Procès-verbal introuvable")

    if (minutes.status !== "DRAFT") {
      throw MinutesErrors.stateConflict(
        "Seul un procès-verbal au statut DRAFT peut être soumis"
      )
    }

    if (minutes.meeting.status !== "CLOSED") {
      throw MinutesErrors.stateConflict(
        "Le procès-verbal ne peut être soumis que lorsque la réunion est clôturée"
      )
    }

    if (minutes.summary.trim().length === 0) {
      throw MinutesErrors.submissionRequirements(
        "Le résumé de la séance est obligatoire pour soumettre le procès-verbal"
      )
    }

    const presentCount = await tx.meetingParticipant.count({
      where: {
        meetingId: minutes.meetingId,
        attendance: true,
      },
    })
    if (presentCount === 0) {
      throw MinutesErrors.submissionRequirements(
        "Au moins un participant présent est requis pour soumettre le procès-verbal"
      )
    }

    const snapshot = await buildOfficialMinutesSnapshot(tx, minutes.meetingId)
    const now = new Date()
    const nextVersion = minutes.version + 1

    await tx.meetingMinutes.update({
      where: { id },
      data: {
        status: "TO_SIGN",
        version: nextVersion,
        submittedAt: now,
        updatedAt: now,
        snapshotVersion: MINUTES_SNAPSHOT_VERSION,
        officialSnapshot: snapshot,
        secretaryAccountId: freshActor.accountId,
        secretaryName: actorDisplayName(freshActor),
      },
    })

    await insertMinutesNotifications(tx, {
      roles: ["PRESIDENT"],
      senderAccountId: freshActor.accountId,
      senderName: actorDisplayName(freshActor),
      kind: "PV_SIGNATURE",
      title: `PV à signer : ${minutes.reference}`,
      preview: `Le procès-verbal de "${minutes.meeting.title}" a été soumis pour signature.`,
      detail: `Le procès-verbal ${minutes.reference} (version ${nextVersion}) de la réunion "${minutes.meeting.title}" est en attente de votre signature.`,
      context: minutes.reference,
      dedupePrefix: `minutes:${id}:submit:v${nextVersion}`,
      minutesId: id,
    })

    await insertMinutesAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "MINUTES_SUBMITTED",
      entityId: id,
      details: { status: "TO_SIGN", version: nextVersion },
    })
  })

  return getMinutes(actor, id)
}

/* -------------------------------- Retour pour correction -------------------- */

export async function returnMinutes(
  actor: Actor,
  id: string,
  input: ReturnMinutesInput
): Promise<MinutesDetailDto> {
  requireCapability(actor, "minutes.review")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "minutes.review")

    const minutes = await findMinutesForUpdate(tx, id)
    if (!minutes) throw Errors.notFound("Procès-verbal introuvable")

    if (minutes.status !== "TO_SIGN") {
      throw MinutesErrors.stateConflict(
        "Seul un procès-verbal au statut TO_SIGN peut être retourné pour correction"
      )
    }

    if (minutes.meeting.status !== "CLOSED") {
      throw MinutesErrors.stateConflict(
        "Le retour pour correction n'est possible que pour une réunion clôturée"
      )
    }

    const now = new Date()
    await tx.meetingMinutes.update({
      where: { id },
      data: {
        status: "DRAFT",
        returnedAt: now,
        updatedAt: now,
        correctionNote: input.correctionNote,
        presidentName: actorDisplayName(freshActor),
      },
    })

    await insertMinutesNotifications(tx, {
      roles: ["SECRETARY"],
      senderAccountId: freshActor.accountId,
      senderName: actorDisplayName(freshActor),
      kind: "PV_CORRECTION",
      title: `PV à corriger : ${minutes.reference}`,
      preview: `Des corrections ont été demandées sur le PV ${minutes.reference}.`,
      detail: `Le président a retourné le procès-verbal ${minutes.reference} ("${minutes.meeting.title}") pour correction : ${input.correctionNote}`,
      context: minutes.reference,
      dedupePrefix: `minutes:${id}:return:${now.getTime()}`,
      minutesId: id,
    })

    await insertMinutesAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "MINUTES_RETURNED",
      entityId: id,
      details: { status: "DRAFT", version: minutes.version },
    })
  })

  return getMinutes(actor, id)
}

/* -------------------------------- Signature --------------------------------- */

export async function signMinutes(
  actor: Actor,
  id: string,
  input: SignMinutesInput
): Promise<MinutesDetailDto> {
  requireCapability(actor, "minutes.review")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "minutes.review")

    const minutes = await findMinutesForUpdate(tx, id)
    if (!minutes) throw Errors.notFound("Procès-verbal introuvable")

    if (minutes.status !== "TO_SIGN") {
      throw MinutesErrors.stateConflict(
        "Seul un procès-verbal au statut TO_SIGN peut être signé"
      )
    }

    if (minutes.meeting.status !== "CLOSED") {
      throw MinutesErrors.stateConflict(
        "La signature n'est possible que pour une réunion clôturée"
      )
    }

    if (minutes.version !== input.expectedVersion) {
      throw MinutesErrors.versionConflict()
    }

    const now = new Date()
    const signerName = actorDisplayName(freshActor)

    await tx.meetingMinutes.update({
      where: { id },
      data: {
        status: "SIGNED",
        signedAt: now,
        updatedAt: now,
        signedByAccountId: freshActor.accountId,
        signedByName: signerName,
        presidentName: signerName,
      },
    })

    await tx.meeting.update({
      where: { id: minutes.meetingId },
      data: { status: "MINUTES_SIGNED" },
    })

    await insertMinutesNotifications(tx, {
      roles: ["SECRETARY"],
      senderAccountId: freshActor.accountId,
      senderName: signerName,
      kind: "PV_SIGNE",
      title: `PV signé : ${minutes.reference}`,
      preview: `Le procès-verbal ${minutes.reference} a été signé par le président.`,
      detail: `Le procès-verbal ${minutes.reference} ("${minutes.meeting.title}") a été signé officiellement.`,
      context: minutes.reference,
      dedupePrefix: `minutes:${id}:signed`,
      minutesId: id,
    })

    await insertMinutesNotifications(tx, {
      roles: ["ARCHIVIST"],
      senderAccountId: freshActor.accountId,
      senderName: signerName,
      kind: "PV_ARCHIVES",
      title: `PV à archiver : ${minutes.reference}`,
      preview: `Le procès-verbal signé ${minutes.reference} est prêt pour archivage.`,
      detail: `Le procès-verbal ${minutes.reference} ("${minutes.meeting.title}") est signé et prêt à être archivé.`,
      context: minutes.reference,
      dedupePrefix: `minutes:${id}:ready-archive`,
      minutesId: id,
    })

    await insertMinutesAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "MINUTES_SIGNED",
      entityId: id,
      details: {
        version: minutes.version,
        status: "SIGNED",
      },
    })
  })

  return getMinutes(actor, id)
}

/* -------------------------------- Archivage PV ------------------------------ */

export async function archiveMinutes(
  actor: Actor,
  id: string
): Promise<MinutesDetailDto> {
  requireCapability(actor, "archives.archive")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "archives.archive")

    const minutes = await findMinutesForUpdate(tx, id)
    if (!minutes) throw Errors.notFound("Procès-verbal introuvable")

    if (minutes.status !== "SIGNED") {
      throw MinutesErrors.archiveNotEligible(
        "Seul un procès-verbal signé (SIGNED) peut être archivé"
      )
    }

    const now = new Date()
    await tx.meetingMinutes.update({
      where: { id },
      data: {
        status: "ARCHIVED",
        archivedAt: now,
        updatedAt: now,
        archivedByAccountId: freshActor.accountId,
        archivedByName: actorDisplayName(freshActor),
      },
    })

    await insertMinutesAuditEvent(tx, {
      actorAccountId: freshActor.accountId,
      operation: "MINUTES_ARCHIVED",
      entityId: id,
      details: { status: "ARCHIVED", version: minutes.version },
    })
  })

  return getMinutes(actor, id)
}
