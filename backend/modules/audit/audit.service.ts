import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { AuditOperation } from "./audit.catalog"
import type { AuditEventDto, ListAuditEventsQuery } from "./audit.dto"

import { readDb } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { auditDefinition, projectAuditDetails } from "./audit.catalog"
import { findAuditEventsPage, insertAuditEvent } from "./audit.repository"

type AuditEventInput = {
  actorAccountId?: string | null
  operation: AuditOperation
  entityType: string
  entityId: string
  details?: unknown
}

/** L'appelant fournit la transaction de la mutation. L'instant vient de PostgreSQL. */
export async function record(tx: Tx, event: AuditEventInput): Promise<void> {
  const { actorAccountId, operation, entityType, entityId, details } = event
  if (auditDefinition(operation)?.entityType !== entityType.toUpperCase()) {
    throw Errors.internal()
  }
  const projected = projectAuditDetails(operation, entityType, details)
  await insertAuditEvent(tx, {
    actorAccountId,
    operation,
    entityType,
    entityId,
    details: projected ?? undefined,
  })
}

export function listAuditEvents(actor: Actor, query: ListAuditEventsQuery) {
  requireCapability(actor, "audit.read")
  if (actor.role !== "ADMIN") throw Errors.forbidden()

  return readDb.$transaction(
    async (tx) => {
      await revalidateActor(tx, actor)
      const { rows, total } = await findAuditEventsPage(tx, query)
      const data = rows.map(
        ({ actor: account, occurredAt, details, ...event }): AuditEventDto => ({
          ...event,
          occurredAt: occurredAt.toISOString(),
          actor: account && {
            currentName: `${account.firstName} ${account.lastName}`,
            currentRole: account.role,
            isActive: account.isActive,
          },
          details: projectAuditDetails(
            event.operation,
            event.entityType,
            details
          ),
        })
      )
      return { data, page: { number: query.page, size: query.pageSize, total } }
    },
    { isolationLevel: "RepeatableRead" }
  )
}
