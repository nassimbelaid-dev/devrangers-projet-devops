/**
 * Règles métier du prototype local. Fonctions pures : aucun appel réseau,
 * aucune manipulation de l'authentification ni écriture sur disque.
 */
import { captureMinutes } from "@/features/documents/utils"
import { committeeSeats } from "@/features/members/mock-data"
import { validateMemberSeat } from "@/features/members/utils"
import {
  calculateBallot,
  removeStaleVotes,
  seatRepresentations,
} from "@/features/votes/utils"

import type { AgendaProposal } from "@/features/agenda/types"
import type { ActionRecord, DecisionRecord } from "@/features/decisions/types"
import type {
  CommitteeDocument,
  MeetingMinutes,
} from "@/features/documents/types"
import type { AgendaItem, Meeting } from "@/features/meetings/types"
import type { CommitteeMemberRecord } from "@/features/members/types"
import type {
  CommitteeNotification,
  NotificationKind,
  NotificationTarget,
} from "@/features/notifications/types"
import type { BallotSession } from "@/features/votes/types"
import type { AuthUser } from "@/lib/auth/permissions"
import { ACTION_PRIORITIES, ACTION_STATUSES } from "@/features/decisions/types"

export const NOTIFICATION_REMINDER_WINDOWS = {
  meetingBeforeStartMs: 24 * 60 * 60 * 1000,
  actionBeforeDueMs: 48 * 60 * 60 * 1000,
  checkEveryMs: 60 * 1000,
} as const
export type NotificationRecipient = Pick<
  AuthUser,
  "id" | "role" | "memberId" | "isActive"
>

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  )
}

function isClockTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  return Boolean(match && Number(match[1]) < 24 && Number(match[2]) < 60)
}

/** Rappels simulés côté navigateur : aucune exécution n'est garantie application fermée. */
export function createReminderNotifications(
  state: DemoState,
  recipients: NotificationRecipient[],
  now = new Date()
): DemoState {
  const events: CommitteeNotification[] = []
  for (const meeting of state.meetings) {
    if (meeting.status !== "Planifiée") continue
    const startsAt = new Date(
      `${meeting.date}T${meeting.startTime}:00+01:00`
    ).getTime()
    const remaining = startsAt - now.getTime()
    if (
      remaining <= 0 ||
      remaining > NOTIFICATION_REMINDER_WINDOWS.meetingBeforeStartMs
    )
      continue
    for (const memberId of meeting.participantIds)
      for (const recipient of recipients.filter(
        (item) => item.isActive !== false && item.memberId === memberId
      )) {
        events.push(
          notification(
            "rappel-reunion",
            `Rappel : ${meeting.title}`,
            `La réunion commence le ${meeting.date} à ${meeting.startTime}, à ${meeting.location}.`,
            `Réunion ${meeting.id}`,
            "/meetings",
            recipient.id,
            {
              category: "meetings",
              entityType: "meeting",
              entityId: meeting.id,
              dedupeKey: `meeting-reminder:${meeting.id}:${meeting.date}:${meeting.startTime}:${recipient.id}`,
            }
          )
        )
      }
  }
  for (const action of state.actions) {
    if (action.status === "Terminée") continue
    const deadline = new Date(`${action.dueDate}T23:59:59+01:00`).getTime()
    const remaining = deadline - now.getTime()
    const kind =
      remaining < 0
        ? "action-en-retard"
        : remaining <= NOTIFICATION_REMINDER_WINDOWS.actionBeforeDueMs
          ? "rappel-action"
          : null
    if (!kind) continue
    const recipient = recipients.find(
      (item) => item.isActive !== false && item.memberId === action.assigneeId
    )
    if (!recipient) continue
    events.push(
      notification(
        kind,
        `${kind === "action-en-retard" ? "Action en retard" : "Échéance prochaine"} : ${action.title}`,
        `Échéance : ${action.dueDate}.`,
        `Action ${action.id}`,
        "/actions",
        recipient.id,
        {
          category: "actions",
          entityType: "action",
          entityId: action.id,
          dedupeKey: `action-reminder:${kind}:${action.id}:${action.dueDate}:${recipient.id}`,
        }
      )
    )
  }
  return withNotifications(state, events)
}

export interface DemoState {
  meetings: Meeting[]
  members: CommitteeMemberRecord[]
  decisions: DecisionRecord[]
  actions: ActionRecord[]
  ballots: BallotSession[]
  documents: CommitteeDocument[]
  minutes: MeetingMinutes[]
  agenda: AgendaProposal[]
  notifications: CommitteeNotification[]
}

export type CollectionKey = keyof DemoState
export type TransitionResult = { state: DemoState; error?: string }

export type WorkflowAction =
  | "start"
  | "close"
  | "cancel"
  | "submit-minutes"
  | "return-minutes"
  | "sign-minutes"
export function sendMeetingInvitations(
  state: DemoState,
  meetingId: string,
  actor: { id: string; role: string },
  recipients: NotificationRecipient[]
): TransitionResult {
  const meeting = state.meetings.find((item) => item.id === meetingId)
  if (actor.role !== "secretary")
    return { state, error: "Seul le secrétaire peut envoyer les convocations." }
  if (!meeting || meeting.status !== "Planifiée")
    return {
      state,
      error: "Les convocations sont disponibles pour une réunion planifiée.",
    }
  const now = new Date().toISOString()
  const sendId = `${now}:${notificationSequence + 1}`
  const notices = meeting.participantIds.flatMap((memberId) =>
    recipients
      .filter(
        (recipient) =>
          recipient.isActive !== false && recipient.memberId === memberId
      )
      .map((recipient) =>
        notification(
          "convocation",
          `Convocation : ${meeting.title}`,
          `Réunion prévue le ${meeting.date} à ${meeting.startTime}, ${meeting.endTime}, à ${meeting.location}.`,
          `Convocation ${meeting.id}`,
          "/meetings",
          recipient.id,
          {
            category: "meetings",
            entityType: "meeting",
            entityId: meeting.id,
            senderId: actor.id,
            dedupeKey: `invitation:${meeting.id}:${sendId}:${recipient.id}`,
          }
        )
      )
  )
  if (!notices.length)
    return {
      state,
      error: "Aucun participant ne possède de compte destinataire associé.",
    }
  return {
    state: {
      ...state,
      meetings: state.meetings.map((m) =>
        m.id === meetingId ? { ...m, invitationsSentAt: now } : m
      ),
      notifications: withNotifications(state, notices).notifications,
    },
  }
}
export function applyMeetingWorkflow(
  state: DemoState,
  action: WorkflowAction,
  meetingId: string,
  actor: { id: string; firstName: string; lastName: string; role: string },
  minutesId?: string,
  recipients: NotificationRecipient[] = []
): TransitionResult {
  const meeting = state.meetings.find((item) => item.id === meetingId)
  if (!meeting) return { state, error: "Réunion introuvable." }
  const minutes = minutesId
    ? state.minutes.find((item) => item.id === minutesId)
    : undefined
  const now = new Date().toISOString()
  const roleRecipient = (role: string) =>
    recipients.find((item) => item.role === role && item.isActive !== false)?.id
  const presidentId = roleRecipient("president")
  const secretaryId = roleRecipient("secretary")
  const archivistId = roleRecipient("archivist")
  if (action === "cancel") {
    if (actor.role !== "secretary" || meeting.status !== "Planifiée")
      return {
        state,
        error: "Seul le secrétaire peut annuler une réunion planifiée.",
      }

    const invited = new Set(
      state.notifications
        .filter(
          (item) => item.kind === "convocation" && item.entityId === meeting.id
        )
        .map((item) => item.recipientId)
    )
    const notices = meeting.invitationsSentAt
      ? recipients
          .filter((item) => item.isActive !== false && invited.has(item.id))
          .map((recipient) => ({
            ...notification(
              "reunion-annulee",
              "Réunion annulée",
              meeting.title,
              `Réunion ${meeting.id}`,
              "/meetings",
              recipient.id,
              {
                category: "meetings",
                entityType: "meeting",
                entityId: meeting.id,
                senderId: actor.id,
                dedupeKey: `meeting-cancel:${meeting.id}:${recipient.id}`,
              }
            ),
            titleKey: "Réunion annulée",
            messageKey: "La réunion {title} a été annulée.",
            templateValues: { title: meeting.title },
          }))
      : []
    return {
      state: withNotifications(
        {
          ...state,
          meetings: state.meetings.map((item) =>
            item.id === meeting.id ? { ...item, status: "Annulée" } : item
          ),
        },
        notices
      ),
    }
  }
  if (action === "start") {
    if (actor.role !== "president")
      return { state, error: "Seul le président peut démarrer la réunion." }
    if (meeting.status !== "Planifiée")
      return { state, error: "Seule une réunion planifiée peut démarrer." }
    if (
      !meeting.title.trim() ||
      !meeting.date ||
      !meeting.startTime ||
      !meeting.endTime ||
      !meeting.location.trim() ||
      !meeting.participantIds.length
    )
      return {
        state,
        error:
          "Renseignez le titre, la date, les horaires, la salle et au moins un participant avant le démarrage.",
      }
    if (!meeting.agenda.some((item) => item.status === "Validé"))
      return {
        state,
        error:
          "Ajoutez au moins un point d'ordre du jour validé avant le démarrage.",
      }
    return {
      state: {
        ...state,
        meetings: state.meetings.map((item) =>
          item.id === meetingId
            ? { ...item, status: "En cours", startedAt: now }
            : item
        ),
      },
    }
  }
  if (action === "close") {
    if (actor.role !== "president")
      return { state, error: "Seul le président peut clôturer la réunion." }
    if (meeting.status !== "En cours")
      return { state, error: "Seule une réunion en cours peut être clôturée." }
    const decisionIds = state.decisions
      .filter((d) => d.meetingId === meetingId)
      .map((d) => d.id)
    if (
      state.ballots.some(
        (b) => decisionIds.includes(b.decisionId) && b.state !== "Clôturé"
      )
    )
      return {
        state,
        error:
          "Clôturez tous les scrutins associés avant de clôturer la réunion.",
      }
    return {
      state: {
        ...state,
        meetings: state.meetings.map((item) =>
          item.id === meetingId
            ? { ...item, status: "Clôturée", closedAt: now }
            : item
        ),
      },
    }
  }
  if (!minutes || minutes.meetingId !== meetingId)
    return { state, error: "Procès-verbal introuvable pour cette réunion." }
  if (action === "submit-minutes") {
    if (
      actor.role !== "secretary" ||
      meeting.status !== "Clôturée" ||
      minutes.status !== "Brouillon"
    )
      return {
        state,
        error:
          "Seul le secrétaire peut soumettre un brouillon après clôture de la réunion.",
      }
    const presentMemberIds = meeting.attendance
      ? meeting.participantIds.filter((id) => meeting.attendance?.[id] === true)
      : minutes.presentMemberIds
    if (!minutes.summary.trim() || !presentMemberIds.length)
      return {
        state,
        error: "Le PV doit contenir un compte rendu et au moins une présence.",
      }
    const updated = {
      ...minutes,
      status: "À signer" as const,
      presentMemberIds,
      snapshotVersion: 1 as const,
      officialSnapshot: captureMinutes(
        minutes,
        meeting,
        state.decisions,
        state.members,
        state.actions,
        state.ballots
      ),
      submittedAt: now,
      updatedAt: now,
      version: minutes.version + 1,
    }
    return {
      state: withNotifications(
        {
          ...state,
          minutes: state.minutes.map((p) =>
            p.id === minutes.id ? updated : p
          ),
        },
        [
          userNotification(
            "pv-signature",
            "Procès-verbal en attente de signature",
            `${meeting.title} · soumis par ${actor.firstName} ${actor.lastName} le ${new Date(now).toLocaleString()}.`,
            `PV ${minutes.reference}`,
            "/documents",
            presidentId,
            `${minutes.id}`
          ),
        ]
      ),
    }
  }
  if (action === "return-minutes") {
    if (
      actor.role !== "president" ||
      meeting.status !== "Clôturée" ||
      minutes.status !== "À signer"
    )
      return {
        state,
        error:
          "Seul le président peut retourner un PV en attente de signature.",
      }
    const updated = {
      ...minutes,
      status: "Brouillon" as const,
      returnedAt: now,
      updatedAt: now,
      version: minutes.version + 1,
    }
    return {
      state: withNotifications(
        {
          ...state,
          minutes: state.minutes.map((p) =>
            p.id === minutes.id ? updated : p
          ),
        },
        [
          userNotification(
            "pv-correction",
            "Correction du procès-verbal demandée",
            `${meeting.title} · le président demande une correction.`,
            `PV ${minutes.reference}`,
            "/documents",
            secretaryId,
            minutes.id
          ),
        ]
      ),
    }
  }
  if (action === "sign-minutes") {
    if (
      !minutes.officialSnapshot &&
      minutes.status === "À signer" &&
      actor.role === "president"
    )
      return {
        state,
        error:
          "Un PV soumis doit être retourné puis soumis à nouveau pour établir son instantané.",
      }
    if (
      actor.role !== "president" ||
      meeting.status !== "Clôturée" ||
      minutes.status !== "À signer" ||
      minutes.signedAt
    )
      return {
        state,
        error:
          "Seul le président peut signer une seule fois le PV d'une réunion clôturée.",
      }
    const signed = {
      ...minutes,
      status: "Signé" as const,
      signedBy: `${actor.firstName} ${actor.lastName}`,
      signedAt: now,
      updatedAt: now,
      version: minutes.version + 1,
    }
    return {
      state: withNotifications(
        {
          ...state,
          minutes: state.minutes.map((p) => (p.id === minutes.id ? signed : p)),
          meetings: state.meetings.map((item) =>
            item.id === meetingId ? { ...item, status: "PV signé" } : item
          ),
        },
        [
          userNotification(
            "pv-signe",
            "Procès-verbal signé",
            `${meeting.title} · signé par ${actor.firstName} ${actor.lastName}.`,
            `PV ${minutes.reference}`,
            "/documents",
            secretaryId,
            minutes.id
          ),
          userNotification(
            "pv-archives",
            "Procès-verbal disponible pour archivage",
            `${meeting.title} · le PV signé peut être pris en charge par les archives.`,
            `PV ${minutes.reference}`,
            "/documents",
            archivistId,
            minutes.id
          ),
        ]
      ),
    }
  }
  return { state, error: "Action de workflow inconnue." }
}
let notificationSequence = 0

function notification(
  kind: NotificationKind,
  title: string,
  detail: string,
  context: string,
  target: NotificationTarget,
  recipientId?: string,
  extra: Partial<CommitteeNotification> = {}
): CommitteeNotification {
  notificationSequence += 1
  return {
    id: `notification-activite-${Date.now()}-${notificationSequence}`,
    kind,
    priority: kind === "echeance-action" ? "importante" : "normale",
    title,
    preview: detail,
    detail,
    context,
    target,
    createdAt: new Date().toISOString(),
    read: false,
    archived: false,
    recipientId,
    category: extra.category ?? "meetings",
    messageKey: extra.messageKey ?? `notification-message-${kind}`,
    ...extra,
  }
}

function userNotification(
  kind: NotificationKind,
  title: string,
  detail: string,
  context: string,
  target: NotificationTarget,
  recipientId: string | undefined,
  recordId?: string
): CommitteeNotification | null {
  if (!recipientId) return null
  const item = notification(kind, title, detail, context, target, recipientId)
  return {
    ...item,
    category: "minutes" as const,
    entityType: "minutes" as const,
    entityId: recordId,
    target,
  }
}

function withNotifications(
  state: DemoState,
  events: Array<CommitteeNotification | null>
): DemoState {
  const candidates = events.filter((item): item is CommitteeNotification =>
    Boolean(item)
  )
  const keys = new Set(
    state.notifications.flatMap((item) =>
      item.dedupeKey ? [item.dedupeKey] : []
    )
  )
  const unique = candidates.filter((item) => {
    if (!item.dedupeKey) return true
    if (keys.has(item.dedupeKey)) return false
    keys.add(item.dedupeKey)
    return true
  })
  return unique.length
    ? { ...state, notifications: [...unique, ...state.notifications] }
    : state
}

function agendaView(
  proposals: AgendaProposal[],
  meetingId: string
): AgendaItem[] {
  return proposals
    .filter((p) => p.meetingId === meetingId && p.status === "Validé")
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "Validé" ? -1 : 1
      return (
        (a.order ?? 9999) - (b.order ?? 9999) ||
        a.createdAt.localeCompare(b.createdAt)
      )
    })
    .map(({ id, title, proposedById, status }) => ({
      id,
      title,
      proposedById,
      status,
    }))
}

function sameAgenda(a: AgendaItem[], b: AgendaItem[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Compare proposal content while ignoring fields editable only by reviewers. */
export function isAgendaReviewOnly(
  previous: AgendaProposal,
  next: AgendaProposal
): boolean {
  const content = (proposal: AgendaProposal) =>
    JSON.stringify(
      Object.entries(proposal).filter(
        ([key]) =>
          !["status", "order", "reviewedById", "reviewNote"].includes(key)
      )
    )
  return content(previous) === content(next)
}

/** Le module collaboratif est la source de vérité des points, statuts et ordres. */
export function attachAgenda(
  meetings: Meeting[],
  proposals: AgendaProposal[]
): Meeting[] {
  return meetings.map((meeting) => {
    const agenda = agendaView(proposals, meeting.id)
    return sameAgenda(meeting.agenda, agenda) ? meeting : { ...meeting, agenda }
  })
}

/** Explique pourquoi une suppression ne peut pas être faite sans casser les liens existants. */
export function deletionIssue(
  state: DemoState,
  key: "meetings" | "members" | "decisions",
  id: string
): string | null {
  if (key === "meetings") {
    if (
      state.decisions.some((d) => d.meetingId === id) ||
      state.documents.some((d) => d.meetingId === id) ||
      state.minutes.some((p) => p.meetingId === id)
    ) {
      return "Cette réunion possède des décisions, documents ou procès-verbaux associés. Dissociez ces éléments avant de la supprimer."
    }
  }
  if (key === "members") {
    if (
      state.meetings.some((m) => m.participantIds.includes(id)) ||
      state.agenda.some(
        (a) => a.proposedById === id || a.reviewedById === id
      ) ||
      state.actions.some((a) => a.assigneeId === id) ||
      state.minutes.some((m) => m.presentMemberIds.includes(id)) ||
      state.ballots.some(
        (b) =>
          b.presentMemberIds.includes(id) ||
          Object.values(b.votes).some((v) => v.memberId === id)
      )
    ) {
      return "Ce membre participe à des réunions, actions, ordres du jour, PV ou votes. Réattribuez ses éléments avant sa suppression."
    }
  }
  if (key === "decisions") {
    if (
      state.actions.some((a) => a.decisionId === id) ||
      state.ballots.some((b) => b.decisionId === id)
    ) {
      return "Cette décision est liée à des actions ou à un scrutin. Supprimez ou dissociez d’abord ces éléments."
    }
  }
  return null
}

export function applyDemoChange<K extends CollectionKey>(
  state: DemoState,
  key: K,
  value: DemoState[K],
  recipients: NotificationRecipient[] = []
): TransitionResult {
  // Les collections doivent être remplacées par de nouvelles références immuables.
  if (Object.is(state[key], value)) return { state }
  const next = { ...state, [key]: value } as DemoState
  const events: CommitteeNotification[] = []

  if (key === "members") {
    const emails = new Set<string>()
    const memberIds = new Set<string>()
    for (const member of next.members) {
      const email = member.email.trim().toLocaleLowerCase()
      if (
        !member.id ||
        memberIds.has(member.id) ||
        !member.name.trim() ||
        !email ||
        emails.has(email)
      )
        return {
          state,
          error:
            "Chaque membre doit avoir un identifiant, un nom et une adresse e-mail uniques.",
        }
      memberIds.add(member.id)
      emails.add(email)
      if (!committeeSeats.some((seat) => seat.id === member.seatId))
        return { state, error: "Le siège sélectionné n'existe pas." }
      if (
        !isIsoDate(member.mandateStart) ||
        !isIsoDate(member.mandateEnd) ||
        member.mandateEnd < member.mandateStart
      )
        return { state, error: "Les dates du mandat sont invalides." }
      const seatIssue = validateMemberSeat(member, next.members)
      if (seatIssue) return { state, error: seatIssue }
      const specialRole = [
        "Président",
        "Secrétaire",
        "Responsable archives",
      ].includes(member.role)
      if (
        specialRole &&
        next.members.some(
          (other) =>
            other.id !== member.id &&
            other.role === member.role &&
            member.mandateStart <= other.mandateEnd &&
            other.mandateStart <= member.mandateEnd
        )
      )
        return {
          state,
          error:
            "Une fonction dirigeante ne peut être attribuée à deux membres sur une même période.",
        }
    }
    for (const account of recipients)
      if (
        account.memberId &&
        !next.members.some((member) => member.id === account.memberId)
      )
        return {
          state,
          error:
            "Un compte utilisateur est encore associé au membre supprimé. Réattribuez ou dissociez ce compte avant la suppression.",
        }
    for (const member of state.members) {
      if (!next.members.some((m) => m.id === member.id)) {
        const issue = deletionIssue(state, "members", member.id)
        if (issue) return { state, error: issue }
      }
    }
    for (const member of next.members) {
      const previous = state.members.find((item) => item.id === member.id)
      if (
        !previous ||
        (previous.mandateStart === member.mandateStart &&
          previous.mandateEnd === member.mandateEnd &&
          previous.seatId === member.seatId &&
          previous.kind === member.kind &&
          previous.role === member.role)
      )
        continue
      if (
        state.meetings.some(
          (meeting) =>
            ["En cours", "Clôturée", "PV signé"].includes(meeting.status) &&
            meeting.participantIds.includes(member.id)
        )
      )
        return { state, error: "Un mandat utilisé en séance est protégé." }
      const conflict = state.meetings.find(
        (meeting) =>
          meeting.status === "Planifiée" &&
          meeting.participantIds.includes(member.id) &&
          (meeting.date < member.mandateStart ||
            meeting.date > member.mandateEnd)
      )
      if (conflict)
        return {
          state,
          error: "Ce mandat ne couvre plus la date d’une réunion planifiée.",
        }
    }
    // Une modification de mandat/siège peut invalider un vote enregistré.
    next.ballots = next.ballots.map((b) => {
      if (b.state === "Clôturé") return b
      const decision = state.decisions.find((d) => d.id === b.decisionId)
      const date =
        state.meetings.find((m) => m.id === decision?.meetingId)?.date ?? ""
      const seats = seatRepresentations(
        next.members,
        committeeSeats,
        date,
        b.presentMemberIds
      )
      const votes = removeStaleVotes(b.votes, seats)
      return Object.keys(votes).length === Object.keys(b.votes).length
        ? b
        : { ...b, votes }
    })
  }

  if (key === "meetings") {
    for (const meeting of state.meetings) {
      if (!next.meetings.some((m) => m.id === meeting.id)) {
        const issue = deletionIssue(state, "meetings", meeting.id)
        if (issue) return { state, error: issue }
        next.agenda = next.agenda.filter((p) => p.meetingId !== meeting.id)
      }
    }
    for (const meeting of next.meetings) {
      const old = state.meetings.find((m) => m.id === meeting.id)
      if (old && JSON.stringify(old) === JSON.stringify(meeting)) continue
      if (old?.status === "Annulée")
        return {
          state,
          error: "Une réunion annulée ne peut plus être modifiée.",
        }
      if (
        !isIsoDate(meeting.date) ||
        new Set(meeting.participantIds).size !==
          meeting.participantIds.length ||
        meeting.participantIds.some(
          (id) =>
            !next.members.some(
              (member) =>
                member.id === id &&
                member.mandateStart <= meeting.date &&
                member.mandateEnd >= meeting.date
            )
        )
      )
        return {
          state,
          error:
            "Les participants doivent être des membres uniques dont le mandat couvre la date de la réunion.",
        }
      if (
        !isClockTime(meeting.startTime) ||
        !isClockTime(meeting.endTime) ||
        meeting.endTime <= meeting.startTime
      )
        return {
          state,
          error: "La date et les horaires de la réunion sont invalides.",
        }
      if (
        meeting.agenda.some(
          (item) =>
            !next.members.some((member) => member.id === item.proposedById)
        )
      )
        return {
          state,
          error:
            "Chaque point d'ordre du jour doit avoir un auteur membre existant.",
        }
      if (
        Object.keys(meeting.attendance ?? {}).some(
          (id) => !meeting.participantIds.includes(id)
        )
      )
        return {
          state,
          error:
            "La feuille de présence contient un identifiant qui ne participe pas à cette réunion.",
        }
      if (!old && meeting.status !== "Planifiée")
        return {
          state,
          error: "Une nouvelle réunion doit commencer au statut Planifiée.",
        }
      if (!old && meeting.agenda.some((item) => item.status !== "Proposé"))
        return {
          state,
          error:
            "Les nouveaux points d'une réunion doivent attendre la validation du président.",
        }
      if (
        old &&
        old.status !== "Planifiée" &&
        JSON.stringify({
          ...old,
          agenda: [],
          attendance: undefined,
          invitationsSentAt: undefined,
        }) !==
          JSON.stringify({
            ...meeting,
            agenda: [],
            attendance: undefined,
            invitationsSentAt: undefined,
          })
      ) {
        return {
          state,
          error:
            "Les informations historiques d'une réunion démarrée sont verrouillées.",
        }
      }
      if (old && old.status !== meeting.status)
        return {
          state,
          error:
            "Le statut d'une réunion ne peut être modifié que par une action du workflow.",
        }
      if (!sameAgenda(old?.agenda ?? [], meeting.agenda)) {
        return {
          state,
          error: "Gérez les propositions depuis le module Ordre du jour.",
        }
      }
      if (
        old &&
        JSON.stringify(old.attendance ?? {}) !==
          JSON.stringify(meeting.attendance ?? {})
      ) {
        const participantIds = new Set(meeting.participantIds)
        const attendanceEntries = Object.entries(meeting.attendance ?? {})
        if (
          attendanceEntries.some(
            ([id, value]) =>
              !participantIds.has(id) || typeof value !== "boolean"
          )
        )
          return {
            state,
            error:
              "La feuille de présence ne peut contenir que les participants de cette réunion.",
          }
        const present = attendanceEntries
          .filter(([, value]) => value)
          .map(([id]) => id)
        const decisionIds = next.decisions
          .filter((d) => d.meetingId === meeting.id)
          .map((d) => d.id)
        next.ballots = next.ballots.map((ballot) => {
          if (
            !decisionIds.includes(ballot.decisionId) ||
            ballot.state === "Clôturé"
          )
            return ballot
          const seats = seatRepresentations(
            next.members,
            committeeSeats,
            meeting.date,
            present
          )
          return {
            ...ballot,
            presentMemberIds: present,
            votes: removeStaleVotes(ballot.votes, seats),
          }
        })
        next.minutes = next.minutes.map((minutes) =>
          minutes.meetingId === meeting.id && minutes.status === "Brouillon"
            ? { ...minutes, presentMemberIds: present }
            : minutes
        )
      }
      if (!old && meeting.status === "Planifiée") {
        // Une réunion créée n'est pas une convocation envoyée. L'envoi explicite est fait par le secrétaire.
      } else if (
        old &&
        old.invitationsSentAt &&
        meeting.status === "Planifiée" &&
        JSON.stringify({
          title: old.title,
          date: old.date,
          startTime: old.startTime,
          endTime: old.endTime,
          location: old.location,
          description: old.description,
          participantIds: old.participantIds,
        }) !==
          JSON.stringify({
            title: meeting.title,
            date: meeting.date,
            startTime: meeting.startTime,
            endTime: meeting.endTime,
            location: meeting.location,
            description: meeting.description,
            participantIds: meeting.participantIds,
          })
      ) {
        const memberIds = new Set([
          ...old.participantIds,
          ...meeting.participantIds,
        ])
        const changedVersion = JSON.stringify({
          title: meeting.title,
          date: meeting.date,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          location: meeting.location,
          description: meeting.description,
          participantIds: meeting.participantIds,
        })
        for (const memberId of memberIds)
          for (const account of recipients.filter(
            (item) => item.isActive !== false && item.memberId === memberId
          ))
            events.push(
              notification(
                "reunion-modifiee",
                `Réunion modifiée : ${meeting.title}`,
                `Les informations de la réunion ${meeting.title} ont été modifiées (${meeting.date}, ${meeting.startTime}, ${meeting.location}).`,
                `Réunion ${meeting.id}`,
                "/meetings",
                account.id,
                {
                  category: "meetings",
                  entityType: "meeting",
                  entityId: meeting.id,
                  dedupeKey: `meeting-change:${meeting.id}:${changedVersion}:${account.id}`,
                }
              )
            )
      }
    }
    next.meetings = attachAgenda(next.meetings, next.agenda)
  }

  if (key === "agenda") {
    if (new Set(next.agenda.map(({ id }) => id)).size !== next.agenda.length)
      return {
        state,
        error: "Les identifiants des propositions doivent être uniques.",
      }
    for (const proposal of state.agenda) {
      if (next.agenda.some((item) => item.id === proposal.id)) continue
      if (
        proposal.status === "Validé" ||
        state.decisions.some(
          (decision) => decision.agendaProposalId === proposal.id
        ) ||
        !state.meetings.some(
          (meeting) =>
            meeting.id === proposal.meetingId && meeting.status === "Planifiée"
        )
      )
        return { state, error: "Cette proposition ne peut pas être retirée." }
    }
    for (const proposal of next.agenda) {
      const meeting = next.meetings.find(
        (item) => item.id === proposal.meetingId
      )
      const old = state.agenda.find((item) => item.id === proposal.id)
      if (old && JSON.stringify(old) === JSON.stringify(proposal)) continue
      if (
        !proposal.title.trim() ||
        (proposal.status === "Rejeté" && !proposal.reviewNote?.trim())
      )
        return {
          state,
          error: "Indiquez un titre et un motif pour tout rejet.",
        }
      if (!old && proposal.status !== "Proposé")
        return {
          state,
          error:
            "Une nouvelle proposition doit être soumise au statut Proposé.",
        }
      if (
        meeting &&
        meeting.status !== "Planifiée" &&
        (!old || JSON.stringify(old) !== JSON.stringify(proposal))
      )
        return {
          state,
          error:
            "L'ordre du jour est verrouillé dès le démarrage de la réunion.",
        }
      if (!old)
        for (const account of recipients.filter(
          (item) => item.role === "president" && item.isActive !== false
        ))
          events.push(
            notification(
              "proposition-agenda",
              `Nouvelle proposition : ${proposal.title}`,
              `Une proposition a été ajoutée à l'ordre du jour de ${meeting?.title ?? "la réunion"}.`,
              `Proposition ${proposal.id}`,
              "/agenda",
              account.id,
              {
                category: "agenda",
                entityType: "agenda",
                entityId: proposal.id,
                dedupeKey: `agenda-proposal:${proposal.id}:${account.id}`,
              }
            )
          )
      else if (old.status !== proposal.status)
        for (const account of recipients.filter(
          (item) =>
            item.isActive !== false && item.memberId === proposal.proposedById
        ))
          events.push(
            notification(
              "revue-agenda",
              `Proposition ${proposal.status.toLowerCase()} : ${proposal.title}`,
              `La proposition concernant ${meeting?.title ?? "la réunion"} a été ${proposal.status.toLowerCase()}.`,
              `Proposition ${proposal.id}`,
              "/agenda",
              account.id,
              {
                category: "agenda",
                entityType: "agenda",
                entityId: proposal.id,
                dedupeKey: `agenda-review:${proposal.id}:${proposal.status}:${account.id}`,
              }
            )
          )
    }
    if (
      next.agenda.some((p) => !state.meetings.some((m) => m.id === p.meetingId))
    ) {
      return {
        state,
        error:
          "Un point d'ordre du jour doit être associé à une réunion existante.",
      }
    }
    next.meetings = attachAgenda(next.meetings, next.agenda)
  }

  if (key === "decisions") {
    for (const decision of state.decisions) {
      if (!next.decisions.some((d) => d.id === decision.id)) {
        const issue = deletionIssue(state, "decisions", decision.id)
        if (issue) return { state, error: issue }
      }
    }
    for (const decision of next.decisions) {
      const old = state.decisions.find((d) => d.id === decision.id)
      const meetingForDecision = next.meetings.find(
        (m) => m.id === decision.meetingId
      )
      if (!old) {
        if (
          !decision.id ||
          next.decisions.filter((item) => item.id === decision.id).length !==
            1 ||
          !decision.reference.trim() ||
          !decision.title.trim() ||
          !isIsoDate(decision.date) ||
          next.decisions.some(
            (item) =>
              item.id !== decision.id &&
              item.reference.trim().toLocaleLowerCase() ===
                decision.reference.trim().toLocaleLowerCase()
          ) ||
          decision.status !== "En attente" ||
          (decision.agendaProposalId &&
            !next.agenda.some(
              (item) =>
                item.id === decision.agendaProposalId &&
                item.meetingId === decision.meetingId &&
                item.status === "Validé"
            )) ||
          !meetingForDecision ||
          meetingForDecision.status !== "En cours"
        )
          return {
            state,
            error:
              "Une nouvelle décision doit avoir une référence unique, rester en attente et être liée à une réunion en cours.",
          }
        continue
      }
      const archiveOnly =
        old !== undefined &&
        (old.status === "Adoptée" || old.status === "Rejetée") &&
        !old.archivedAt &&
        Boolean(
          decision.archivedAt &&
            Number.isFinite(Date.parse(decision.archivedAt)) &&
            decision.archivedBy?.trim()
        ) &&
        JSON.stringify({
          ...old,
          archivedAt: undefined,
          archivedBy: undefined,
        }) ===
          JSON.stringify({
            ...decision,
            archivedAt: undefined,
            archivedBy: undefined,
          })
      if (!next.meetings.some((m) => m.id === decision.meetingId)) {
        return {
          state,
          error: "Cette décision doit être associée à une réunion existante.",
        }
      }
      if (
        meetingForDecision &&
        meetingForDecision.status !== "En cours" &&
        (!old || JSON.stringify(old) !== JSON.stringify(decision)) &&
        !archiveOnly
      )
        return {
          state,
          error:
            "Les décisions d'une séance ne peuvent être modifiées que pendant une réunion en cours.",
        }
      if (
        old &&
        old.status === "Adoptée" &&
        decision.status !== "Adoptée" &&
        next.actions.some((a) => a.decisionId === decision.id)
      ) {
        return {
          state,
          error:
            "Une décision avec des actions associées ne peut pas perdre son statut Adoptée.",
        }
      }
      if (old && old.status !== decision.status) {
        const closedBallot = next.ballots.find(
          (b) => b.decisionId === decision.id && b.state === "Clôturé"
        )
        if (closedBallot) {
          const date =
            next.meetings.find((m) => m.id === decision.meetingId)?.date ?? ""
          const result = calculateBallot(
            closedBallot,
            next.members,
            committeeSeats,
            date
          ).outcome
          const expected =
            result === "Adoptée"
              ? "Adoptée"
              : result === "Rejetée"
                ? "Rejetée"
                : "En attente"
          if (decision.status !== expected) {
            return {
              state,
              error:
                "Le résultat d’un scrutin clôturé est définitif. Sans quorum, la décision reste en attente.",
            }
          }
        }
      }
      if (
        old &&
        old.status !== decision.status &&
        (decision.status === "Adoptée" || decision.status === "Rejetée")
      ) {
        const meeting = next.meetings.find(
          (item) => item.id === decision.meetingId
        )
        for (const memberId of meeting?.participantIds ?? [])
          for (const account of recipients.filter(
            (item) => item.isActive !== false && item.memberId === memberId
          ))
            events.push(
              notification(
                "avis-decision",
                `Décision : ${decision.title}`,
                `Statut : ${decision.status}. Référence ${decision.reference}.`,
                `Décision ${decision.reference}`,
                "/actions",
                account.id,
                {
                  category: "decisions",
                  entityType: "decision",
                  entityId: decision.id,
                  dedupeKey: `decision-publication:${decision.id}:${decision.status}:${account.id}`,
                }
              )
            )
      }
    }
  }

  if (key === "actions") {
    for (const action of state.actions) {
      if (
        !next.actions.some((item) => item.id === action.id) &&
        state.minutes.some(
          (minutes) =>
            (minutes.status === "Signé" || minutes.status === "Archivé") &&
            minutes.officialSnapshot?.actions.some(
              (entry) => entry.id === action.id
            )
        )
      )
        return {
          state,
          error:
            "Une action figurant dans un PV signé ne peut pas être supprimée.",
        }
    }
    for (const action of next.actions) {
      const old = state.actions.find((a) => a.id === action.id)
      if (old && JSON.stringify(old) === JSON.stringify(action)) continue
      if (
        !action.title.trim() ||
        !ACTION_STATUSES.includes(action.status) ||
        !ACTION_PRIORITIES.includes(action.priority)
      )
        return {
          state,
          error:
            "L’action doit avoir un titre, un statut et une priorité valides.",
        }
      if (
        action.decisionId &&
        !next.decisions.some(
          (d) => d.id === action.decisionId && d.status === "Adoptée"
        )
      ) {
        return {
          state,
          error:
            "L'action doit être liée à une décision adoptée (ou rester sans décision).",
        }
      }
      if (!next.members.some((m) => m.id === action.assigneeId)) {
        return {
          state,
          error: "Le responsable sélectionné n'existe plus dans l'annuaire.",
        }
      }
      if (!isIsoDate(action.dueDate))
        return { state, error: "La date d'échéance de l'action est invalide." }
      const linkedDecision = action.decisionId
        ? next.decisions.find((decision) => decision.id === action.decisionId)
        : undefined
      if (linkedDecision && action.dueDate < linkedDecision.date)
        return {
          state,
          error:
            "L'échéance d'une action ne peut précéder la décision associée.",
        }
      if (action.status !== "Terminée") {
        const currentAssignee = recipients.find(
          (item) =>
            item.isActive !== false && item.memberId === action.assigneeId
        )
        const oldAssignee =
          old &&
          recipients.find(
            (item) =>
              item.isActive !== false && item.memberId === old.assigneeId
          )
        const type = !old
          ? "action-attribuee"
          : old.assigneeId !== action.assigneeId
            ? "action-reattribuee"
            : old.dueDate !== action.dueDate
              ? "action-echeance-modifiee"
              : null
        const targets =
          type === "action-reattribuee"
            ? [oldAssignee, currentAssignee].filter(
                (item): item is NotificationRecipient => Boolean(item)
              )
            : currentAssignee
              ? [currentAssignee]
              : []
        for (const account of targets)
          events.push(
            notification(
              type ?? "echeance-action",
              `Action : ${action.title}`,
              `${type === "action-echeance-modifiee" ? "Nouvelle échéance" : "Échéance"} : ${action.dueDate}.`,
              `Action ${action.id}`,
              "/actions",
              account.id,
              {
                category: "actions",
                entityType: "action",
                entityId: action.id,
                dedupeKey: `action-change:${type ?? "new"}:${action.id}:${action.assigneeId}:${action.dueDate}:${account.id}`,
              }
            )
          )
      }
    }
  }

  if (key === "ballots") {
    const seenDecisionIds = new Set<string>()
    for (const ballot of next.ballots) {
      if (seenDecisionIds.has(ballot.decisionId)) {
        return {
          state,
          error: "Un seul scrutin peut être associé à une même décision.",
        }
      }
      seenDecisionIds.add(ballot.decisionId)
    }
    const decisions = [...next.decisions]
    for (const ballot of next.ballots) {
      const old = state.ballots.find((b) => b.id === ballot.id)
      if (old && JSON.stringify(old) === JSON.stringify(ballot)) continue
      if (old?.state === "Clôturé") {
        return {
          state,
          error: "Un scrutin clôturé est entièrement immuable.",
        }
      }
      if (
        old &&
        (old.decisionId !== ballot.decisionId ||
          JSON.stringify(old.closedResult) !==
            JSON.stringify(ballot.closedResult))
      ) {
        return {
          state,
          error:
            "L’association et le résultat historique d’un scrutin ne sont pas modifiables.",
        }
      }
      if (!next.decisions.some((d) => d.id === ballot.decisionId)) {
        return {
          state,
          error: "Le scrutin doit être associé à une décision existante.",
        }
      }
      const decisionForBallot = next.decisions.find(
        (d) => d.id === ballot.decisionId
      )
      if (!old && decisionForBallot?.status !== "En attente") {
        return {
          state,
          error:
            "Un scrutin ne peut être créé que pour une décision en attente.",
        }
      }
      const meetingForBallot = next.meetings.find(
        (m) => m.id === decisionForBallot?.meetingId
      )
      if (!meetingForBallot || meetingForBallot.status !== "En cours")
        return {
          state,
          error: "Le scrutin doit être lié à une réunion existante.",
        }
      if (
        !old &&
        (ballot.state !== "Ouvert" ||
          ballot.closedResult ||
          Object.keys(ballot.votes).length)
      )
        return {
          state,
          error: "Un nouveau scrutin doit être ouvert et sans vote.",
        }
      if (ballot.state !== "Clôturé") {
        const meetingPresence = meetingForBallot.participantIds
          .filter((id) => meetingForBallot.attendance?.[id] === true)
          .sort()
        if (
          JSON.stringify([...ballot.presentMemberIds].sort()) !==
          JSON.stringify(meetingPresence)
        )
          return {
            state,
            error:
              "Les présences du scrutin doivent reprendre la feuille de présence de la réunion.",
          }
      }
      if (
        new Set(ballot.presentMemberIds).size !==
          ballot.presentMemberIds.length ||
        ballot.presentMemberIds.some(
          (id) => !meetingForBallot.participantIds.includes(id)
        )
      )
        return {
          state,
          error:
            "Les présences du scrutin doivent correspondre aux participants uniques de la réunion.",
        }
      if (
        !Number.isFinite(ballot.quorumPercent) ||
        ballot.quorumPercent < 1 ||
        ballot.quorumPercent > 100 ||
        !Number.isFinite(ballot.majorityPercent ?? 50) ||
        (ballot.majorityPercent ?? 50) < 1 ||
        (ballot.majorityPercent ?? 50) > 100
      )
        return {
          state,
          error:
            "Les seuils de quorum et de majorité doivent être compris entre 1 et 100 %.",
        }
      const activeRepresentations = seatRepresentations(
        next.members,
        committeeSeats,
        meetingForBallot.date,
        ballot.presentMemberIds
      )
      const voterIds = new Set<string>()
      for (const [seatId, vote] of Object.entries(ballot.votes)) {
        const representation = activeRepresentations.find(
          (seat) => seat.seatId === seatId
        )
        if (
          vote.seatId !== seatId ||
          !representation ||
          representation.representativeId !== vote.memberId ||
          voterIds.has(vote.memberId) ||
          !["pour", "contre", "abstention"].includes(vote.choice)
        )
          return {
            state,
            error:
              "Chaque siège ne peut avoir qu'un vote valide de son représentant actuel.",
          }
        voterIds.add(vote.memberId)
      }
      if (meetingForBallot.status !== "En cours") {
        return {
          state,
          error:
            "Les scrutins ne peuvent être modifiés que pendant une réunion en cours.",
        }
      }
      const meetingPresence = meetingForBallot.participantIds
        .filter((id) => meetingForBallot.attendance?.[id] === true)
        .sort()
      if (
        ballot.state !== "Clôturé" &&
        JSON.stringify([...ballot.presentMemberIds].sort()) !==
          JSON.stringify(meetingPresence)
      )
        return {
          state,
          error:
            "Les présences du scrutin doivent reprendre la feuille de présence de la réunion.",
        }
      if (!old || old.state === ballot.state) continue
      const index = decisions.findIndex((d) => d.id === ballot.decisionId)
      if (index < 0) continue
      const decision = decisions[index]
      let newStatus: DecisionRecord["status"] = "En attente"
      if (ballot.state === "Clôturé") {
        const meetingDate =
          next.meetings.find((m) => m.id === decision.meetingId)?.date ?? ""
        const summary = calculateBallot(
          ballot,
          next.members,
          committeeSeats,
          meetingDate
        )
        newStatus =
          summary.outcome === "Adoptée"
            ? "Adoptée"
            : summary.outcome === "Rejetée"
              ? "Rejetée"
              : "En attente"
        next.ballots = next.ballots.map((item) =>
          item.id === ballot.id ? { ...item, closedResult: summary } : item
        )
      }
      if (
        newStatus !== "Adoptée" &&
        next.actions.some((a) => a.decisionId === decision.id)
      ) {
        return {
          state,
          error:
            "Ce scrutin est lié à une décision ayant des actions. Dissociez-les avant de changer son résultat.",
        }
      }
      if (decision.status !== newStatus) {
        decisions[index] = { ...decision, status: newStatus }
        if (newStatus === "Adoptée" || newStatus === "Rejetée") {
          for (const memberId of meetingForBallot?.participantIds ?? [])
            for (const account of recipients.filter(
              (item) => item.isActive !== false && item.memberId === memberId
            ))
              events.push(
                notification(
                  "avis-decision",
                  `Résultat du scrutin : ${decision.title}`,
                  `Décision ${decision.reference} : ${newStatus}.`,
                  `Décision ${decision.reference}`,
                  "/votes",
                  account.id,
                  {
                    category: "decisions",
                    entityType: "ballot",
                    entityId: ballot.id,
                    dedupeKey: `ballot-result:${ballot.id}:${newStatus}:${account.id}`,
                  }
                )
              )
        }
      }
    }
    next.decisions = decisions
  }

  if (key === "documents") {
    for (const item of next.documents) {
      const old = state.documents.find((entry) => entry.id === item.id)
      if (
        JSON.stringify(old) !== JSON.stringify(item) &&
        (!["Comité", "Présidence", "Archives"].includes(item.visibility) ||
          [old?.meetingId, item.meetingId].some((id) =>
            state.meetings.some(
              (meeting) => meeting.id === id && meeting.status === "Annulée"
            )
          ))
      )
        return { state, error: "Ce document ne peut pas être modifié." }
    }
    if (
      next.documents.some(
        (d) => d.meetingId && !next.meetings.some((m) => m.id === d.meetingId)
      )
    ) {
      return {
        state,
        error: "Le document doit être rattaché à une réunion existante.",
      }
    }
  }
  if (key === "minutes") {
    if (
      new Set(next.minutes.map((item) => item.id)).size !==
        next.minutes.length ||
      new Set(next.minutes.map((item) => item.meetingId)).size !==
        next.minutes.length
    )
      return { state, error: "Un seul procès-verbal est autorisé par réunion." }
    if (
      next.minutes.some(
        (m) => !next.meetings.some((meeting) => meeting.id === m.meetingId)
      )
    ) {
      return {
        state,
        error: "Le procès-verbal doit être associé à une réunion existante.",
      }
    }
    for (const item of next.minutes) {
      const old = state.minutes.find((p) => p.id === item.id)
      const meeting = next.meetings.find((m) => m.id === item.meetingId)
      if (
        new Set(item.presentMemberIds).size !== item.presentMemberIds.length ||
        item.presentMemberIds.some(
          (memberId) => !meeting?.participantIds.includes(memberId)
        )
      )
        return {
          state,
          error:
            "La liste de présence du procès-verbal doit contenir uniquement les participants de sa réunion.",
        }
      if (meeting?.attendance && item.status === "Brouillon") {
        const meetingPresence = Object.entries(meeting.attendance)
          .filter(([, present]) => present)
          .map(([memberId]) => memberId)
          .sort()
        if (
          JSON.stringify([...item.presentMemberIds].sort()) !==
          JSON.stringify(meetingPresence)
        )
          return {
            state,
            error:
              "La présence du procès-verbal doit reprendre la feuille de présence de la réunion.",
          }
      }
      if (old && old.status !== item.status)
        return {
          state,
          error: "Le statut du PV doit évoluer par une action métier dédiée.",
        }
      if (
        old &&
        old.status !== "Brouillon" &&
        JSON.stringify(old) !== JSON.stringify(item)
      )
        return {
          state,
          error:
            "Un PV soumis ou signé ne peut pas être modifié sans retour pour correction.",
        }
      if (
        !old &&
        meeting?.status !== "En cours" &&
        meeting?.status !== "Clôturée"
      )
        return {
          state,
          error: "Un PV peut être créé pendant ou après la réunion.",
        }
      if (
        old &&
        meeting?.status !== "En cours" &&
        meeting?.status !== "Clôturée" &&
        meeting?.status !== "PV signé"
      )
        return {
          state,
          error: "Le PV ne peut être modifié que pendant ou après la réunion.",
        }
    }
  }

  return { state: withNotifications(next, events) }
}
