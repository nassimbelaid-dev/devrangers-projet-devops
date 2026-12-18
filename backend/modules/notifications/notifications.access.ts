import type { DbClient } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { NotificationTarget } from "./notifications.dto"

import { findVisibleAction } from "../actions/actions.repository"
import { buildAgendaProposalVisibilityWhere } from "../agenda/agenda.repository"
import { buildVisibilityWhere } from "../meetings/meetings.repository"

export async function canReadNotificationTarget(
  db: DbClient,
  actor: Actor,
  target: NotificationTarget
) {
  const { id, type } = target
  const meeting = buildVisibilityWhere(actor)
  const select = { id: true } as const

  switch (type) {
    case "MEETING":
      return !!(await db.meeting.findFirst({
        where: { AND: [{ id }, meeting] },
        select,
      }))
    case "AGENDA":
      return !!(await db.agendaProposal.findFirst({
        where: { id, ...buildAgendaProposalVisibilityWhere(actor) },
        select,
      }))
    case "DECISION":
      return !!(await db.decision.findFirst({ where: { id, meeting }, select }))
    case "BALLOT":
      return !!(await db.ballot.findFirst({
        where: { id, decision: { meeting } },
        select,
      }))
    case "ACTION":
      return !!(await findVisibleAction(db, actor, id))
    case "MINUTES":
      // Politique de la fiche PV en attendant le module propriétaire.
      return !!(await db.meetingMinutes.findFirst({
        where: {
          id,
          meeting,
          ...(actor.role === "PRESIDENT" || actor.role === "SECRETARY"
            ? {}
            : { status: { in: ["SIGNED", "ARCHIVED"] } }),
        },
        select,
      }))
  }
}
