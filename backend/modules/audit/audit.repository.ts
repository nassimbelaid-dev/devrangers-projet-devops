import type { Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { ListAuditEventsQuery } from "./audit.dto"

export function insertAuditEvent(
  tx: Tx,
  data: Prisma.AuditEventUncheckedCreateInput
) {
  return tx.auditEvent.create({ data, select: { id: true } })
}

export async function findAuditFilterValues(db: DbClient) {
  const [accounts, codes] = await Promise.all([
    db.account.findMany({
      where: { auditEvents: { some: {} } },
      select: { id: true, firstName: true, lastName: true, isActive: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
    }),
    db.auditEvent.groupBy({ by: ["operation", "entityType"] }),
  ])
  return { accounts, codes }
}

export async function findAuditEventsPage(
  db: DbClient,
  query: ListAuditEventsQuery
) {
  const where: Prisma.AuditEventWhereInput = {
    occurredAt: { gte: query.from, lt: query.to },
    actorAccountId: query.actorAccountId,
    // Prisma utilise ILIKE pour cette égalité PostgreSQL. Le souligné est littéral.
    entityType: query.entityType
      ? { equals: query.entityType.replaceAll("_", "\\_"), mode: "insensitive" }
      : undefined,
    operation: query.operation,
  }
  const total = await db.auditEvent.count({ where })
  if (query.page > Math.ceil(total / query.pageSize)) return { rows: [], total }

  const rows = await db.auditEvent.findMany({
    where,
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
    select: {
      id: true,
      occurredAt: true,
      actorAccountId: true,
      actor: {
        select: { firstName: true, lastName: true, role: true, isActive: true },
      },
      operation: true,
      entityType: true,
      entityId: true,
      details: true,
    },
  })
  return { rows, total }
}
