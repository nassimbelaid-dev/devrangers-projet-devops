import { hasUiText } from "@/features/ui-text"

import type { AuditEventDto } from "@/lib/api/audit"
import type { AuditOperation } from "@backend/modules/audit/audit.catalog"

import { getRoleLabel, sessionRoles } from "@/lib/auth/permissions"

export const auditTimeZone = "Africa/Algiers"
const civilDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: auditTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export function auditDayBoundary(day: string, followingDay = false) {
  if (!day) return undefined
  const utc = new Date(`${day}T00:00:00.000Z`)
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== day)
    return null
  if (followingDay) utc.setUTCDate(utc.getUTCDate() + 1)
  if (utc.getUTCFullYear() < 1 || utc.getUTCFullYear() > 9999) return null
  const target = utc.toISOString().slice(0, 10)

  // Repère le premier instant du jour civil, y compris lors d’un changement d’heure.
  const utcSeconds = utc.getTime() / 1000
  let lower = utcSeconds - 86_400
  let upper = utcSeconds + 86_400
  while (lower < upper) {
    const middle = Math.floor((lower + upper) / 2)
    if (civilDay.format(middle * 1000).padStart(10, "0") < target)
      lower = middle + 1
    else upper = middle
  }
  return new Date(lower * 1000).toISOString()
}

type Translate = (key: string) => string

const modules = {
  ACCOUNT: "Comptes",
  MEMBER: "Membres",
  MANDATE: "Mandats",
  SEAT: "Sièges",
  MEETING: "Réunions",
  AGENDA: "Ordre du jour",
  DECISION: "Décisions",
  BALLOT: "Scrutins",
  ACTION: "Actions",
  DOCUMENT: "Documents",
  MINUTES: "Procès-verbaux",
}

const operations = {
  CREATE_ACCOUNT: "Créer",
  UPDATE_ACCOUNT: "Modifier",
  DEACTIVATE_ACCOUNT: "Désactiver",
  REACTIVATE_ACCOUNT: "Réactiver",
  MEMBER_CREATED: "Créer",
  MEMBER_UPDATED: "Modifier",
  MEMBER_DELETED: "Supprimer",
  MANDATE_CREATED: "Créer",
  MANDATE_UPDATED: "Modifier",
  MANDATE_DELETED: "Supprimer",
  SEAT_CREATED: "Créer",
  SEAT_UPDATED: "Modifier",
  MEETING_PLANNED: "Planifier",
  MEETING_UPDATED: "Modifier",
  MEETING_PARTICIPANTS_REPLACED: "Modifier les participants",
  MEETING_INVITATIONS_SENT: "Convoquer",
  MEETING_REMINDER_SENT: "Envoi d’un rappel de réunion",
  MEETING_ATTENDANCE_UPDATED: "Mettre à jour les présences",
  MEETING_CANCELLED: "Annuler",
  MEETING_STARTED: "Démarrer",
  MEETING_CLOSED: "Clôturer",
  AGENDA_PROPOSAL_CREATED: "Proposer",
  AGENDA_PROPOSAL_UPDATED: "Modifier",
  AGENDA_ATTACHMENT_ADDED: "Ajouter une pièce jointe",
  AGENDA_PROPOSAL_APPROVED: "Valider",
  AGENDA_PROPOSAL_REJECTED: "Rejeter",
  AGENDA_REORDERED: "Réordonner",
  AGENDA_PROPOSAL_DELETED: "Supprimer",
  DECISION_CREATED: "Créer",
  BALLOT_OPENED: "Ouvrir le scrutin",
  BALLOT_THRESHOLDS_UPDATED: "Modifier les seuils",
  BALLOT_VOTE_RECORDED: "Bulletin mis à jour",
  BALLOT_VOTE_RETRACTED: "Retirer mon vote",
  BALLOT_CLOSED: "Clôturer",
  ACTION_CREATED: "Créer",
  ACTION_UPDATED: "Modifier",
  ACTION_REASSIGNED: "Réattribution",
  ACTION_REMINDER_SENT: "Envoi d’un rappel d’action",
  ACTION_MOVED: "Déplacer",
  ACTION_STATUS_CHANGED: "Changer le statut",
  ACTION_DELETED: "Supprimer",
  DOCUMENT_CREATED: "Créer",
  DOCUMENT_UPDATED: "Modifier",
  DOCUMENT_VERSION_ADDED: "Nouvelle version",
  DOCUMENT_APPROVED: "Valider",
  IMPORT_HISTORICAL_DECISION: "Import historique",
  IMPORT_HISTORICAL_MINUTES: "Import historique",
  MINUTES_CREATED: "Créer",
  MINUTES_UPDATED: "Modifier",
  MINUTES_SUBMITTED: "Soumettre",
  MINUTES_RETURNED: "Demander une correction",
  MINUTES_SIGNED: "Signer",
  MINUTES_ARCHIVED: "Archiver",
  DECISION_ARCHIVED: "Archiver",
  DOCUMENT_ARCHIVED: "Archiver",
} satisfies Record<AuditOperation, string>

const values = {
  TODO: "À faire",
  IN_PROGRESS: "En cours",
  DONE: "Terminée",
  DRAFT: "Brouillon",
  TO_SIGN: "À signer",
  SIGNED: "Signé",
  ARCHIVED: "Archivé",
  APPROVED: "Validé",
  REJECTED: "Rejeté",
  COMMITTEE: "Comité",
  PRESIDENCY: "Présidence",
  ARCHIVES: "Archives",
  frontend_fixture: "Import historique",
  firstName: "Prénom",
  lastName: "Nom",
  fullName: "Nom complet",
  email: "Adresse e-mail",
  phone: "Téléphone",
  title: "Titre",
  description: "Description",
  role: "Rôle",
  isActive: "Compte actif",
  memberId: "Identifiant du membre",
  seatId: "Identifiant du siège",
  label: "Libellé",
  function: "Fonction",
  kind: "Type",
  type: "Type",
  startDate: "Date de début",
  endDate: "Date de fin",
  meetingId: "Identifiant de la réunion",
  meetingDate: "Date de la réunion",
  startTime: "Heure de début",
  endTime: "Heure de fin",
  location: "Lieu",
  participants: "Participants",
  participantsCount: "Participants",
  recipientCount: "Destinataires",
  isResend: "Renvoi",
  updatedCount: "Présences mises à jour",
  invalidatedVotesCount: "Votes invalidés",
  notifiedRecipientsCount: "Destinataires notifiés",
  startedAt: "Début effectif",
  closedAt: "Clôture effective",
  proposalCount: "Propositions",
  agendaProposalId: "Identifiant de la proposition",
  decisionId: "Identifiant de la décision",
  decision: "Décision",
  quorumPercent: "Seuil de quorum (%)",
  majorityPercent: "Seuil de majorité (%)",
  assigneeMemberId: "Responsable",
  previousAssigneeMemberId: "Ancien responsable",
  dueDate: "Échéance",
  previousDueDate: "Ancienne échéance",
  priority: "Priorité",
  sortOrder: "Rang",
  previousSortOrder: "Rang précédent",
  status: "Statut",
  visibility: "Visibilité",
  fileId: "Identifiant du fichier",
  versionId: "Identifiant de la version",
  number: "Version",
  version: "Version",
  source: "Source",
  fields: "Champs modifiés",
  changedFields: "Champs modifiés",
}

function label(catalog: Record<string, string>, key: string, t: Translate) {
  if (Object.hasOwn(catalog, key)) return t(catalog[key])
  return hasUiText(key) ? t(key) : key
}

export const auditModuleLabel = (code: string, t: Translate) =>
  Object.hasOwn(modules, code.toUpperCase())
    ? label(modules, code.toUpperCase(), t)
    : code

export const auditOperationLabel = (code: string, t: Translate) =>
  label(operations, code, t)

export const auditActorName = (event: AuditEventDto, t: Translate) =>
  event.actor?.currentName ?? t("Système ou acteur inconnu")

export const auditActorRole = (event: AuditEventDto, t: Translate) =>
  event.actor ? t(getRoleLabel(sessionRoles[event.actor.currentRole])) : "—"

function detailValue(value: unknown, t: Translate) {
  if (typeof value === "boolean") return t(value ? "Oui" : "Non")
  if (typeof value === "number") return String(value)
  if (typeof value === "string") return label(values, value, t)
  return "—"
}

export function auditDetailLines(
  details: AuditEventDto["details"],
  t: Translate
) {
  if (!details) return []
  const lines: { key: string; label: string; value: string }[] = []
  for (const [key, value] of Object.entries(details)) {
    if (key === "previousStatus" && typeof details.status === "string") continue
    const text = Array.isArray(value)
      ? value.map((item) => detailValue(item, t)).join(", ")
      : detailValue(value, t)
    const previousStatus = key === "status" && details.previousStatus
    lines.push({
      key,
      label: label(values, key, t),
      value:
        typeof previousStatus === "string" && previousStatus !== value
          ? `${detailValue(previousStatus, t)} → ${text}`
          : text,
    })
  }
  return lines
}

export function normalizeAuditSearch(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
}

export function matchesAuditSearch(
  event: AuditEventDto,
  query: string,
  t: Translate
) {
  return normalizeAuditSearch(
    [
      auditActorName(event, t),
      auditActorRole(event, t),
      event.entityId,
      event.operation,
      auditOperationLabel(event.operation, t),
      event.entityType,
      auditModuleLabel(event.entityType, t),
      ...auditDetailLines(event.details, t).map(
        ({ label, value }) => `${label} ${value}`
      ),
    ].join(" ")
  ).includes(query)
}
