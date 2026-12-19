import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { AuditOperation } from "./audit.catalog"
import type {
  AuditEventDto,
  AuditFiltersDto,
  ListAuditEventsQuery,
} from "./audit.dto"

import { readDb } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { auditDefinition, projectAuditDetails } from "./audit.catalog"
import { auditEntityType, auditOperationCode } from "./audit.dto"
import {
  findAuditEventsPage,
  findAuditFilterValues,
  insertAuditEvent,
} from "./audit.repository"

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

function readAudit<T>(actor: Actor, read: (tx: Tx) => Promise<T>) {
  requireCapability(actor, "audit.read")
  if (actor.role !== "ADMIN") throw Errors.forbidden()

  return readDb.$transaction(
    async (tx) => {
      await revalidateActor(tx, actor)
      return read(tx)
    },
    { isolationLevel: "RepeatableRead" }
  )
}

export function listAuditEvents(actor: Actor, query: ListAuditEventsQuery) {
  return readAudit(actor, async (tx) => {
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
  })
}

export function getAuditFilters(actor: Actor): Promise<AuditFiltersDto> {
  return readAudit(actor, async (tx) => {
    const { accounts, codes } = await findAuditFilterValues(tx)
    const operations = new Set<string>()
    const entityTypes = new Set<string>()
    for (const code of codes) {
      const operation = auditOperationCode.safeParse(code.operation)
      const entityType = auditEntityType.safeParse(code.entityType)
      if (operation.success) operations.add(operation.data)
      if (entityType.success) entityTypes.add(entityType.data)
    }
    return {
      actors: accounts.map(({ firstName, lastName, ...account }) => ({
        ...account,
        currentName: `${firstName} ${lastName}`,
      })),
      operations: [...operations].sort(),
      entityTypes: [...entityTypes].sort(),
    }
  })
}
