import type { DocumentVisibility, Prisma } from "@/generated/prisma/client"
import type { Actor } from "../auth/auth.dto"

import { buildVisibilityWhere } from "../meetings/meetings.repository"

function allowedVisibilities(actor: Actor): DocumentVisibility[] {
  if (actor.role === "MEMBER") return ["COMMITTEE"]
  if (actor.role === "SECRETARY") return ["COMMITTEE", "PRESIDENCY"]
  return ["COMMITTEE", "PRESIDENCY", "ARCHIVES"]
}

export function canReadDocumentVisibility(
  actor: Actor,
  visibility: DocumentVisibility
) {
  return allowedVisibilities(actor).includes(visibility)
}

export function buildDocumentVisibilityWhere(
  actor: Actor
): Prisma.DocumentWhereInput {
  return {
    visibility: { in: allowedVisibilities(actor) },
    OR: [{ meetingId: null }, { meeting: { is: buildVisibilityWhere(actor) } }],
  }
}
