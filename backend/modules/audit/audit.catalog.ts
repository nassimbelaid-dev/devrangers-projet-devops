import { z } from "zod"

import type { AuditDetails } from "./audit.dto"

import { auditInstant } from "./audit.dto"

const uuid = z.string().uuid()
const count = z.number().int().nonnegative().safe()
const day = z.string().date()
const flag = z.boolean()
const actionStatus = z.enum(["TODO", "IN_PROGRESS", "DONE"])
const minutesStatus = z.enum(["DRAFT", "TO_SIGN", "SIGNED", "ARCHIVED"])
const visibility = z.enum(["COMMITTEE", "PRESIDENCY", "ARCHIVES"])
const accountFields = z.array(
  z.enum(["firstName", "lastName", "email", "role", "memberId"])
)
const mandateFields = z.array(
  z.enum(["seatId", "function", "kind", "startDate", "endDate"])
)
const agendaFields = z.array(z.enum(["title", "description"]))
const meetingFields = z.array(
  z.enum([
    "title",
    "description",
    "meetingDate",
    "startTime",
    "endTime",
    "location",
    "participants",
  ])
)
const actionChange = {
  changedFields: z.array(
    z.enum([
      "title",
      "description",
      "assigneeMemberId",
      "decisionId",
      "dueDate",
      "priority",
      "status",
    ])
  ),
  previousAssigneeMemberId: uuid,
  assigneeMemberId: uuid,
  previousDueDate: day,
  dueDate: day,
  decisionId: uuid.nullable(),
}
const actionMove = {
  previousStatus: actionStatus,
  previousSortOrder: count,
  status: actionStatus,
  sortOrder: count,
}
const mandateLink = { memberId: uuid, seatId: uuid }
const documentFields = z.array(
  z.enum(["title", "description", "type", "visibility", "meetingId"])
)
const minutesState = { status: minutesStatus, version: count }
const importSource = { source: z.literal("frontend_fixture") }

function event(
  entityType: string,
  fields: Record<string, z.ZodType<AuditDetails[string]>> = {}
) {
  return { entityType, fields }
}

const auditCatalog = {
  CREATE_ACCOUNT: event("ACCOUNT", { fields: accountFields, isActive: flag }),
  UPDATE_ACCOUNT: event("ACCOUNT", { fields: accountFields }),
  DEACTIVATE_ACCOUNT: event("ACCOUNT", {
    fields: z.array(z.literal("isActive")),
    isActive: z.literal(false),
  }),
  REACTIVATE_ACCOUNT: event("ACCOUNT", {
    fields: z.array(z.literal("isActive")),
    isActive: z.literal(true),
  }),
  MEMBER_CREATED: event("MEMBER"),
  MEMBER_UPDATED: event("MEMBER", {
    fields: z.array(z.enum(["fullName", "email", "phone", "notes"])),
  }),
  MEMBER_DELETED: event("MEMBER"),
  MANDATE_CREATED: event("MANDATE", mandateLink),
  MANDATE_UPDATED: event("MANDATE", { ...mandateLink, fields: mandateFields }),
  MANDATE_DELETED: event("MANDATE", mandateLink),
  SEAT_CREATED: event("SEAT"),
  SEAT_UPDATED: event("SEAT", { fields: z.array(z.literal("label")) }),
  MEETING_PLANNED: event("MEETING", { participantsCount: count }),
  MEETING_UPDATED: event("MEETING", {
    fields: meetingFields,
    participantsCount: count,
  }),
  MEETING_PARTICIPANTS_REPLACED: event("MEETING", { participantsCount: count }),
  MEETING_INVITATIONS_SENT: event("MEETING", {
    recipientCount: count,
    isResend: flag,
  }),
  MEETING_REMINDER_SENT: event("MEETING", { recipientCount: count }),
  MEETING_ATTENDANCE_UPDATED: event("MEETING", {
    updatedCount: count,
    invalidatedVotesCount: count,
  }),
  MEETING_CANCELLED: event("MEETING", { notifiedRecipientsCount: count }),
  MEETING_STARTED: event("MEETING", { startedAt: auditInstant }),
  MEETING_CLOSED: event("MEETING", { closedAt: auditInstant }),
  AGENDA_PROPOSAL_CREATED: event("AGENDA", { meetingId: uuid }),
  AGENDA_PROPOSAL_UPDATED: event("AGENDA", {
    meetingId: uuid,
    fields: agendaFields,
  }),
  AGENDA_ATTACHMENT_ADDED: event("AGENDA", { meetingId: uuid, fileId: uuid }),
  AGENDA_PROPOSAL_APPROVED: event("AGENDA", {
    meetingId: uuid,
    decision: z.literal("APPROVED"),
    sortOrder: count,
  }),
  AGENDA_PROPOSAL_REJECTED: event("AGENDA", {
    meetingId: uuid,
    decision: z.literal("REJECTED"),
  }),
  AGENDA_REORDERED: event("AGENDA", { meetingId: uuid, proposalCount: count }),
  AGENDA_PROPOSAL_DELETED: event("AGENDA", { meetingId: uuid }),
  DECISION_CREATED: event("DECISION", {
    meetingId: uuid,
    agendaProposalId: uuid,
  }),
  BALLOT_OPENED: event("BALLOT", { decisionId: uuid, meetingId: uuid }),
  BALLOT_THRESHOLDS_UPDATED: event("BALLOT", {
    fields: z.array(z.enum(["quorumPercent", "majorityPercent"])),
  }),
  BALLOT_VOTE_RECORDED: event("BALLOT"),
  BALLOT_VOTE_RETRACTED: event("BALLOT"),
  BALLOT_CLOSED: event("BALLOT", { decisionId: uuid }),
  ACTION_CREATED: event("ACTION", {
    assigneeMemberId: uuid,
    decisionId: uuid.nullable(),
    dueDate: day,
    status: actionStatus,
  }),
  ACTION_UPDATED: event("ACTION", actionChange),
  ACTION_REASSIGNED: event("ACTION", actionChange),
  ACTION_REMINDER_SENT: event("ACTION", {
    dueDate: day,
    recipientCount: count,
  }),
  ACTION_MOVED: event("ACTION", actionMove),
  ACTION_STATUS_CHANGED: event("ACTION", actionMove),
  ACTION_DELETED: event("ACTION", { status: actionStatus, sortOrder: count }),
  DOCUMENT_CREATED: event("DOCUMENT", {
    visibility,
    meetingId: uuid.nullable(),
  }),
  DOCUMENT_UPDATED: event("DOCUMENT", {
    fields: documentFields,
    visibility,
    meetingId: uuid.nullable(),
  }),
  DOCUMENT_VERSION_ADDED: event("DOCUMENT", {
    versionId: uuid,
    number: count,
    fileId: uuid,
  }),
  DOCUMENT_APPROVED: event("DOCUMENT", { status: z.literal("APPROVED") }),
  IMPORT_HISTORICAL_DECISION: event("DECISION", importSource),
  IMPORT_HISTORICAL_MINUTES: event("MINUTES", importSource),
  MINUTES_CREATED: event("MINUTES", minutesState),
  MINUTES_UPDATED: event("MINUTES", minutesState),
  MINUTES_SUBMITTED: event("MINUTES", minutesState),
  MINUTES_RETURNED: event("MINUTES", minutesState),
  MINUTES_SIGNED: event("MINUTES", minutesState),
  MINUTES_ARCHIVED: event("MINUTES", minutesState),
  DECISION_ARCHIVED: event("DECISION"),
  DOCUMENT_ARCHIVED: event("DOCUMENT"),
}

export type AuditOperation = keyof typeof auditCatalog

export function auditDefinition(operation: string) {
  return Object.hasOwn(auditCatalog, operation)
    ? auditCatalog[operation as AuditOperation]
    : undefined
}

export function projectAuditDetails(
  operation: string,
  entityType: string,
  source: unknown
): AuditDetails | null {
  const definition = auditDefinition(operation)
  if (
    definition?.entityType !== entityType.toUpperCase() ||
    !source ||
    typeof source !== "object" ||
    Array.isArray(source)
  )
    return null

  const values = source as Record<string, unknown>
  const details: AuditDetails = {}
  for (const [key, schema] of Object.entries(definition.fields)) {
    if (!Object.hasOwn(values, key)) continue
    const field = schema.safeParse(values[key])
    if (field.success) details[key] = field.data
  }
  return Object.keys(details).length ? details : null
}
