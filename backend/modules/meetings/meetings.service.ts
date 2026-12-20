import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  CreateMeetingInput,
  ListMeetingsQuery,
  MeetingDetailDto,
  MeetingSummaryDto,
  Paginated,
  ReplaceParticipantsInput,
  UpdateAttendanceInput,
  UpdateMeetingInput,
} from "./meetings.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { getApplicableMandateForDate } from "../../workflows/mandate-changes"
import { record } from "../audit/audit.service"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { listDomainNotices } from "../notifications/notifications.service"
import * as repository from "./meetings.repository"

/* -------------------------------- Erreurs métier ---------------------------- */

const MeetingErrors = {
  stateConflict: (message: string) =>
    new AppError(409, "MEETING_STATE_CONFLICT", message),

  startRequirements: (message: string) =>
    new AppError(409, "MEETING_START_REQUIREMENTS", message),

  openBallot: (message: string) =>
    new AppError(409, "MEETING_OPEN_BALLOT", message),

  noActiveInvitees: () =>
    new AppError(
      409,
      "NO_ACTIVE_INVITEES",
      "Aucun participant ne dispose d'un compte utilisateur actif à convoquer."
    ),

  noActiveReminderRecipients: () =>
    new AppError(
      409,
      "NO_ACTIVE_REMINDER_RECIPIENTS",
      "Aucun participant ne dispose d’un compte actif pour recevoir le rappel."
    ),

  mandateNotApplicable: (memberNames: readonly string[]) =>
    new AppError(
      422,
      "MANDATE_NOT_APPLICABLE",
      `Aucun mandat valide à la date de la réunion pour : ${memberNames.join(", ")}.`
    ),
}

/* -------------------------------- Helpers internes -------------------------- */

/**
 * Résout pour chaque `memberId` le `mandateId` applicable à `civilDate` (bornes inclusives).
 * Refuse avec 400 si un membre n'existe pas, ou 422 MANDATE_NOT_APPLICABLE si aucun mandat
 * ne couvre la date civile de la séance.
 */
async function resolveParticipantsMandates(
  tx: Tx,
  memberIds: readonly string[],
  civilDate: string
): Promise<Array<{ memberId: string; mandateId: string }>> {
  if (memberIds.length === 0) return []

  const existingMembers = await tx.member.findMany({
    where: { id: { in: [...memberIds] } },
    select: { id: true, fullName: true },
  })
  if (existingMembers.length !== memberIds.length) {
    throw Errors.validation("Un ou plusieurs membres sont introuvables.")
  }

  const invalidMembers: string[] = []
  const resolved: Array<{ memberId: string; mandateId: string }> = []

  for (const memberId of memberIds) {
    const mandate = await getApplicableMandateForDate(tx, memberId, civilDate)
    if (!mandate) {
      invalidMembers.push(memberId)
    } else {
      resolved.push({ memberId, mandateId: mandate.id })
    }
  }

  if (invalidMembers.length > 0) {
    const invalidIds = new Set(invalidMembers)
    throw MeetingErrors.mandateNotApplicable(
      existingMembers
        .filter(({ id }) => invalidIds.has(id))
        .map(({ fullName }) => fullName)
    )
  }

  return resolved
}

function mapPrismaConflict(error: unknown): never {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: string }).code
    if (code === "P2003" || code === "P2014" || code === "23503") {
      throw Errors.conflict(
        "Impossible de retirer un participant déjà référencé par un vote clôturé."
      )
    }
  }
  throw error
}

function senderDisplayName(actor: Actor): string {
  return `${actor.firstName} ${actor.lastName}`.trim() || actor.email
}

/* -------------------------------- Lectures ---------------------------------- */

export async function listMeetings(
  actor: Actor,
  query: ListMeetingsQuery
): Promise<Paginated<MeetingSummaryDto>> {
  const { total, rows } = await readDb.$transaction(
    (tx) =>
      repository.findVisibleMeetings(tx, actor, {
        from: query.from,
        to: query.to,
        status: query.status,
        q: query.q,
        page: query.page,
        pageSize: query.pageSize,
      }),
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

export async function getMeeting(
  actor: Actor,
  id: string
): Promise<MeetingDetailDto> {
  const detail = await readDb.$transaction(
    (tx) => repository.findVisibleMeetingDetail(tx, actor, id),
    { isolationLevel: "RepeatableRead" }
  )
  if (!detail) {
    throw Errors.notFound()
  }
  return detail
}

export function listMeetingNotices(actor: Actor, page: number) {
  return listDomainNotices(actor, "MEETING", page)
}

/* -------------------------------- Planification & Édition ------------------- */

export async function createMeeting(
  actor: Actor,
  input: CreateMeetingInput
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.manage")

  const meetingId = await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.manage")

    const participants = await resolveParticipantsMandates(
      tx,
      input.memberIds ?? [],
      input.meetingDate
    )

    const created = await repository.insertMeeting(tx, {
      title: input.title,
      meetingDate: input.meetingDate,
      startTime: input.startTime,
      endTime: input.endTime,
      location: input.location,
      description: input.description ?? "",
    })

    if (participants.length > 0) {
      await repository.replaceMeetingParticipants(tx, created.id, participants)
    }

    await record(tx, {
      entityType: "MEETING",
      actorAccountId: freshActor.accountId,
      operation: "MEETING_PLANNED",
      entityId: created.id,
      details: { participantsCount: participants.length },
    })

    return created.id
  })

  return getMeeting(actor, meetingId)
}

function auditParticipantsChanged(
  previous: ReadonlyArray<{ memberId: string; mandateId: string }>,
  next: ReadonlyArray<{ memberId: string; mandateId: string }>
) {
  const mandatesByMember = new Map(
    previous.map(({ memberId, mandateId }) => [memberId, mandateId])
  )
  return (
    previous.length !== next.length ||
    next.some(
      ({ memberId, mandateId }) => mandatesByMember.get(memberId) !== mandateId
    )
  )
}

export async function updateMeeting(
  actor: Actor,
  id: string,
  input: UpdateMeetingInput
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.manage")
  const occurrence = crypto.randomUUID()

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.manage")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "PLANNED") {
      throw MeetingErrors.stateConflict(
        "Seule une réunion au statut PLANNED peut être modifiée."
      )
    }

    const currentDate = repository.toCivilDate(existing.meetingDate)
    const currentStart = repository.toLocalTime(existing.startTime)
    const currentEnd = repository.toLocalTime(existing.endTime)

    const nextDate = input.meetingDate ?? currentDate
    const nextStart = input.startTime ?? currentStart
    const nextEnd = input.endTime ?? currentEnd

    if (nextStart >= nextEnd) {
      throw Errors.validation(
        "L'heure de fin doit être strictement postérieure à l'heure de début."
      )
    }

    const oldMemberIds = existing.participants.map((p) => p.memberId)
    const targetMemberIds = input.memberIds ?? oldMemberIds

    // Revalider toute la liste résultante sur la date résultante
    const resolvedParticipants = await resolveParticipantsMandates(
      tx,
      targetMemberIds,
      nextDate
    )

    await repository.updateMeetingFields(tx, id, {
      title: input.title,
      meetingDate: input.meetingDate,
      startTime: input.startTime,
      endTime: input.endTime,
      location: input.location,
      description: input.description,
    })

    const replaceAssignments =
      input.memberIds !== undefined ||
      (input.meetingDate !== undefined && input.meetingDate !== currentDate)
    if (replaceAssignments) {
      try {
        await repository.replaceMeetingParticipants(
          tx,
          id,
          resolvedParticipants
        )
      } catch (error) {
        mapPrismaConflict(error)
      }
    }

    // Détection d'une modification significative après convocation
    const nextTitle = input.title ?? existing.title
    const nextLocation = input.location ?? existing.location
    const participantsChanged =
      input.memberIds !== undefined &&
      (oldMemberIds.length !== targetMemberIds.length ||
        oldMemberIds.some((m) => !targetMemberIds.includes(m)))

    const isSignificantChange =
      nextDate !== currentDate ||
      nextStart !== currentStart ||
      nextEnd !== currentEnd ||
      nextLocation !== existing.location ||
      participantsChanged

    if (existing.invitationsSentAt && isSignificantChange) {
      const unionMemberIds = [...new Set([...oldMemberIds, ...targetMemberIds])]
      const activeAccounts = await repository.findActiveAccountsByMemberIds(
        tx,
        unionMemberIds
      )

      await repository.insertMeetingNotifications(tx, {
        recipientAccountIds: activeAccounts.map((a) => a.id),
        senderAccountId: freshActor.accountId,
        senderName: senderDisplayName(freshActor),
        kind: "REUNION_MODIFIEE",
        title: `Réunion modifiée : ${nextTitle}`,
        preview: `Nouvelle planification le ${nextDate} de ${nextStart} à ${nextEnd} (${nextLocation}).`,
        detail: `La réunion "${nextTitle}" a été mise à jour : ${nextDate}, ${nextStart} - ${nextEnd}, lieu : ${nextLocation}.`,
        context: `${nextDate} · ${nextStart}-${nextEnd}`,
        dedupePrefix: `meeting:${id}:updated:${occurrence}`,
        meetingId: id,
      })
    }

    const changes = {
      title: nextTitle !== existing.title,
      description:
        input.description !== undefined &&
        input.description !== existing.description,
      meetingDate: nextDate !== currentDate,
      startTime: nextStart !== currentStart,
      endTime: nextEnd !== currentEnd,
      location: nextLocation !== existing.location,
      participants:
        replaceAssignments &&
        auditParticipantsChanged(existing.participants, resolvedParticipants),
    }
    const fields = Object.entries(changes)
      .filter(([, changed]) => changed)
      .map(([field]) => field)
    if (fields.length > 0) {
      await record(tx, {
        entityType: "MEETING",
        actorAccountId: freshActor.accountId,
        operation: "MEETING_UPDATED",
        entityId: id,
        details: { fields, participantsCount: resolvedParticipants.length },
      })
    }
  })

  return getMeeting(actor, id)
}

/* -------------------------------- Participants ------------------------------ */

export async function replaceParticipants(
  actor: Actor,
  id: string,
  input: ReplaceParticipantsInput
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.manage")
  const occurrence = crypto.randomUUID()

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.manage")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "PLANNED") {
      throw MeetingErrors.stateConflict(
        "La liste des participants est figée après la sortie du statut PLANNED."
      )
    }

    const meetingDate = repository.toCivilDate(existing.meetingDate)
    const oldMemberIds = existing.participants.map((p) => p.memberId)

    const resolvedParticipants = await resolveParticipantsMandates(
      tx,
      input.memberIds,
      meetingDate
    )

    try {
      await repository.replaceMeetingParticipants(tx, id, resolvedParticipants)
    } catch (error) {
      mapPrismaConflict(error)
    }

    const participantsChanged =
      oldMemberIds.length !== input.memberIds.length ||
      oldMemberIds.some((m) => !input.memberIds.includes(m))

    if (existing.invitationsSentAt && participantsChanged) {
      const unionMemberIds = [...new Set([...oldMemberIds, ...input.memberIds])]
      const activeAccounts = await repository.findActiveAccountsByMemberIds(
        tx,
        unionMemberIds
      )
      const start = repository.toLocalTime(existing.startTime)
      const end = repository.toLocalTime(existing.endTime)

      await repository.insertMeetingNotifications(tx, {
        recipientAccountIds: activeAccounts.map((a) => a.id),
        senderAccountId: freshActor.accountId,
        senderName: senderDisplayName(freshActor),
        kind: "REUNION_MODIFIEE",
        title: `Participants modifiés : ${existing.title}`,
        preview: `La liste des participants de la réunion du ${meetingDate} a été mise à jour.`,
        detail: `La composition des participants pour "${existing.title}" (${meetingDate}, ${start}-${end}) a été modifiée.`,
        context: `${meetingDate} · ${start}-${end}`,
        dedupePrefix: `meeting:${id}:participants:${occurrence}`,
        meetingId: id,
      })
    }

    if (auditParticipantsChanged(existing.participants, resolvedParticipants)) {
      await record(tx, {
        entityType: "MEETING",
        actorAccountId: freshActor.accountId,
        operation: "MEETING_PARTICIPANTS_REPLACED",
        entityId: id,
        details: { participantsCount: resolvedParticipants.length },
      })
    }
  })

  return getMeeting(actor, id)
}

/* --------------------------- Convocations et rappels ------------------------ */

export async function sendInvitations(
  actor: Actor,
  id: string
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.manage")
  const occurrence = crypto.randomUUID()

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.manage")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "PLANNED") {
      throw MeetingErrors.stateConflict(
        "Les convocations ne peuvent être envoyées que pour une réunion PLANNED."
      )
    }

    const memberIds = existing.participants.map((p) => p.memberId)
    const activeAccounts = await repository.findActiveAccountsByMemberIds(
      tx,
      memberIds
    )

    if (activeAccounts.length === 0) {
      throw MeetingErrors.noActiveInvitees()
    }

    const now = new Date()
    const meetingDate = repository.toCivilDate(existing.meetingDate)
    const start = repository.toLocalTime(existing.startTime)
    const end = repository.toLocalTime(existing.endTime)

    await repository.setMeetingInvitationsSentAt(tx, id, now)

    await repository.insertMeetingNotifications(tx, {
      recipientAccountIds: activeAccounts.map((a) => a.id),
      senderAccountId: freshActor.accountId,
      senderName: senderDisplayName(freshActor),
      kind: "CONVOCATION",
      title: `Convocation : ${existing.title}`,
      preview: `Vous êtes convoqué(e) le ${meetingDate} de ${start} à ${end} (${existing.location}).`,
      detail: `Convocation officielle à la réunion "${existing.title}" prévue le ${meetingDate} de ${start} à ${end}, salle : ${existing.location}.`,
      context: `${meetingDate} · ${start}-${end}`,
      dedupePrefix: `meeting:${id}:convocation:${occurrence}`,
      meetingId: id,
    })

    await record(tx, {
      entityType: "MEETING",
      actorAccountId: freshActor.accountId,
      operation: "MEETING_INVITATIONS_SENT",
      entityId: id,
      details: {
        recipientCount: activeAccounts.length,
        isResend: existing.invitationsSentAt !== null,
      },
    })
  })

  return getMeeting(actor, id)
}

export async function sendMeetingReminder(
  actor: Actor,
  id: string
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.manage")
  const occurrence = crypto.randomUUID()

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.manage")

    const meeting = await repository.findMeetingForUpdate(tx, id)
    if (!meeting) throw Errors.notFound()
    if (meeting.status !== "PLANNED") {
      throw MeetingErrors.stateConflict(
        "Un rappel ne peut être envoyé que pour une réunion planifiée."
      )
    }

    const recipients = await repository.findActiveAccountsByMemberIds(
      tx,
      meeting.participants.map(({ memberId }) => memberId)
    )
    if (recipients.length === 0) {
      throw MeetingErrors.noActiveReminderRecipients()
    }

    const date = repository.toCivilDate(meeting.meetingDate)
    const start = repository.toLocalTime(meeting.startTime)
    const end = repository.toLocalTime(meeting.endTime)
    const message = `La réunion est prévue le ${date} de ${start} à ${end} (heure d’Alger), lieu : ${meeting.location}.`
    await repository.insertMeetingNotifications(tx, {
      recipientAccountIds: recipients.map(({ id }) => id),
      senderAccountId: freshActor.accountId,
      senderName: senderDisplayName(freshActor),
      kind: "RAPPEL_REUNION",
      title: `Rappel de réunion : ${meeting.title}`,
      preview: message,
      detail: message,
      context: `${date} · ${start}-${end}`,
      dedupePrefix: `meeting:${id}:manual-reminder:${occurrence}`,
      meetingId: id,
    })

    await record(tx, {
      entityType: "MEETING",
      actorAccountId: freshActor.accountId,
      operation: "MEETING_REMINDER_SENT",
      entityId: id,
      details: { recipientCount: recipients.length },
    })
  })

  return getMeeting(actor, id)
}

/* -------------------------------- Présences --------------------------------- */

export async function updateAttendance(
  actor: Actor,
  id: string,
  input: UpdateAttendanceInput
): Promise<MeetingDetailDto> {
  requireCapability(actor, "attendance.manage")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "attendance.manage")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "IN_PROGRESS") {
      throw MeetingErrors.stateConflict(
        "Les présences ne peuvent être renseignées que pendant une séance IN_PROGRESS."
      )
    }

    const validParticipantIds = new Set(existing.participants.map((p) => p.id))
    const unknown = input.entries.filter(
      (e) => !validParticipantIds.has(e.participantId)
    )
    if (unknown.length > 0) {
      throw Errors.validation(
        "Un ou plusieurs participants n'appartiennent pas à cette réunion."
      )
    }

    const currentById = new Map(
      existing.participants.map((p) => [p.id, p.attendance])
    )
    const effectiveChanges = input.entries.filter(
      (e) => currentById.get(e.participantId) !== e.attendance
    )

    if (effectiveChanges.length > 0) {
      const now = new Date()
      await repository.updateParticipantsAttendance(
        tx,
        id,
        effectiveChanges,
        now
      )
      const removed = await repository.removeIneligibleOpenVotes(
        tx,
        id,
        existing.meetingDate
      )

      await record(tx, {
        entityType: "MEETING",
        actorAccountId: freshActor.accountId,
        operation: "MEETING_ATTENDANCE_UPDATED",
        entityId: id,
        details: {
          updatedCount: effectiveChanges.length,
          invalidatedVotesCount: removed.count,
        },
      })
    }
  })

  return getMeeting(actor, id)
}

/* -------------------------------- Transitions de cycle de vie --------------- */

export async function cancelMeeting(
  actor: Actor,
  id: string
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.manage")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.manage")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "PLANNED") {
      throw MeetingErrors.stateConflict(
        "Seule une réunion au statut PLANNED peut être annulée."
      )
    }

    await repository.setMeetingStatus(tx, id, { status: "CANCELLED" })

    // Retrouver les comptes effectivement convoqués (notifications persistées, même archivées/supprimées)
    const notifiedAccountIds =
      await repository.findPreviouslyNotifiedActiveAccounts(tx, id)

    if (notifiedAccountIds.length > 0) {
      const meetingDate = repository.toCivilDate(existing.meetingDate)
      const start = repository.toLocalTime(existing.startTime)
      const end = repository.toLocalTime(existing.endTime)

      await repository.insertMeetingNotifications(tx, {
        recipientAccountIds: notifiedAccountIds,
        senderAccountId: freshActor.accountId,
        senderName: senderDisplayName(freshActor),
        kind: "REUNION_ANNULEE",
        title: `Réunion annulée : ${existing.title}`,
        preview: `La réunion prévue le ${meetingDate} (${start}-${end}) a été annulée.`,
        detail: `La réunion "${existing.title}" initialement prévue le ${meetingDate} de ${start} à ${end} (${existing.location}) est annulée.`,
        context: `${meetingDate} · ${start}-${end}`,
        dedupePrefix: `meeting:${id}:cancelled`,
        meetingId: id,
      })
    }

    await record(tx, {
      entityType: "MEETING",
      actorAccountId: freshActor.accountId,
      operation: "MEETING_CANCELLED",
      entityId: id,
      details: {
        notifiedRecipientsCount: notifiedAccountIds.length,
      },
    })
  })

  return getMeeting(actor, id)
}

export async function startMeeting(
  actor: Actor,
  id: string
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.run")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.run")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "PLANNED") {
      throw MeetingErrors.stateConflict(
        "Seule une réunion au statut PLANNED peut être démarrée."
      )
    }

    const start = repository.toLocalTime(existing.startTime)
    const end = repository.toLocalTime(existing.endTime)

    const hasCompleteInfo =
      existing.title.trim().length > 0 &&
      existing.location.trim().length > 0 &&
      start < end

    if (!hasCompleteInfo) {
      throw MeetingErrors.startRequirements(
        "Les informations de planification de la réunion sont incomplètes."
      )
    }

    if (existing.participants.length === 0) {
      throw MeetingErrors.startRequirements(
        "Impossible de démarrer une réunion sans participant."
      )
    }

    if (existing.agendaProposals.length === 0) {
      throw MeetingErrors.startRequirements(
        "Impossible de démarrer une réunion sans au moins un point d'ordre du jour approuvé."
      )
    }

    const now = new Date()
    await repository.setMeetingStatus(tx, id, {
      status: "IN_PROGRESS",
      startedAt: now,
    })

    await record(tx, {
      entityType: "MEETING",
      actorAccountId: freshActor.accountId,
      operation: "MEETING_STARTED",
      entityId: id,
      details: {
        startedAt: now.toISOString(),
      },
    })
  })

  return getMeeting(actor, id)
}

export async function closeMeeting(
  actor: Actor,
  id: string
): Promise<MeetingDetailDto> {
  requireCapability(actor, "meetings.run")

  await runInCommitteeTransaction(async (tx) => {
    const freshActor = await revalidateActor(tx, actor)
    requireCapability(freshActor, "meetings.run")

    const existing = await repository.findMeetingForUpdate(tx, id)
    if (!existing) throw Errors.notFound()

    if (existing.status !== "IN_PROGRESS") {
      throw MeetingErrors.stateConflict(
        "Seule une réunion au statut IN_PROGRESS peut être clôturée."
      )
    }

    const openBallotsCount = await repository.countOpenBallotsForMeeting(tx, id)
    if (openBallotsCount > 0) {
      throw MeetingErrors.openBallot(
        "Impossible de clôturer la séance tant qu'un scrutin lié est encore ouvert."
      )
    }

    const now = new Date()
    await repository.setMeetingStatus(tx, id, {
      status: "CLOSED",
      closedAt: now,
    })

    await record(tx, {
      entityType: "MEETING",
      actorAccountId: freshActor.accountId,
      operation: "MEETING_CLOSED",
      entityId: id,
      details: {
        closedAt: now.toISOString(),
      },
    })
  })

  return getMeeting(actor, id)
}
