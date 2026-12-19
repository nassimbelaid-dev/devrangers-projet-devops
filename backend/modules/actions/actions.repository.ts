import type { ActionStatus, Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { NotificationEmission } from "../notifications/notifications.emission"
import type { ListActionsQuery } from "./actions.dto"

import { hasCapability } from "../auth/permissions"
import {
  buildVisibilityWhere,
  fromCivilDate,
} from "../meetings/meetings.repository"
import { emit } from "../notifications/notifications.emission"

const actionSelect = {
  id: true,
  title: true,
  description: true,
  assignee: { select: { id: true, fullName: true } },
  decisionId: true,
  dueDate: true,
  priority: true,
  status: true,
  sortOrder: true,
} satisfies Prisma.CommitteeActionSelect

export type ActionRow = Prisma.CommitteeActionGetPayload<{
  select: typeof actionSelect
}>

const kanbanOrder = [
  { sortOrder: "asc" },
  { id: "asc" },
] satisfies Prisma.CommitteeActionOrderByWithRelationInput[]

export function buildActionVisibilityWhere(
  actor: Actor
): Prisma.CommitteeActionWhereInput {
  if (actor.role === "ADMIN" || hasCapability(actor.role, "actions.manage"))
    return {}
  if (actor.role === "MEMBER" && actor.member) {
    return { assigneeMemberId: actor.member.id }
  }
  return { id: { in: [] } }
}

export async function findActionPage(
  db: DbClient,
  actor: Actor,
  query: ListActionsQuery
) {
  const where: Prisma.CommitteeActionWhereInput = {
    AND: [
      buildActionVisibilityWhere(actor),
      {
        status: query.status,
        assigneeMemberId: query.assigneeMemberId,
        decision: query.decisionId
          ? {
              is: {
                id: query.decisionId,
                meeting: buildVisibilityWhere(actor),
              },
            }
          : undefined,
        dueDate: {
          gte: query.dueFrom ? fromCivilDate(query.dueFrom) : undefined,
          lte: query.dueTo ? fromCivilDate(query.dueTo) : undefined,
        },
      },
    ],
  }
  const total = await db.committeeAction.count({ where })
  const skip = (query.page - 1) * query.pageSize
  const rows =
    skip >= total
      ? []
      : await db.committeeAction.findMany({
          where,
          select: actionSelect,
          orderBy: [{ status: "asc" }, ...kanbanOrder],
          skip,
          take: query.pageSize,
        })
  return { rows, total }
}

export function findVisibleAction(db: DbClient, actor: Actor, id: string) {
  return db.committeeAction.findFirst({
    where: { AND: [{ id }, buildActionVisibilityWhere(actor)] },
    select: actionSelect,
  })
}

export function findVisibleColumn(
  db: DbClient,
  actor: Actor,
  status: ActionStatus,
  take: number
) {
  return db.committeeAction.findMany({
    where: { AND: [{ status }, buildActionVisibilityWhere(actor)] },
    select: actionSelect,
    orderBy: kanbanOrder,
    take,
  })
}

export function findColumnRanks(tx: Tx, status: ActionStatus) {
  return tx.committeeAction.findMany({
    where: { status },
    select: { id: true, sortOrder: true },
    orderBy: kanbanOrder,
  })
}

export async function writeColumnRanks(
  tx: Tx,
  column: Pick<ActionRow, "id" | "sortOrder">[]
) {
  const updates = column.flatMap(({ id, sortOrder }, position) =>
    sortOrder === position ? [] : [{ id, position }]
  )
  if (updates.length === 0) return

  await tx.$executeRaw`
    UPDATE actions AS action
    SET sort_order = ranks.position
    FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS ranks(id uuid, position integer)
    WHERE action.id = ranks.id
  `
}

export function findAssignee(tx: Tx, id: string) {
  return tx.member.findUnique({ where: { id }, select: { id: true } })
}

export function findActiveAssigneeAccounts(tx: Tx, memberIds: string[]) {
  return tx.account.findMany({
    where: { isActive: true, memberId: { in: memberIds } },
    select: { id: true, memberId: true },
  })
}

export function insertAction(
  tx: Tx,
  data: Prisma.CommitteeActionUncheckedCreateInput
) {
  return tx.committeeAction.create({ data, select: actionSelect })
}

export function updateActionRecord(
  tx: Tx,
  id: string,
  data: Prisma.CommitteeActionUncheckedUpdateInput
) {
  return tx.committeeAction.update({
    where: { id },
    data,
    select: actionSelect,
  })
}

export async function deleteActionRecord(tx: Tx, id: string) {
  await tx.committeeAction.delete({ where: { id }, select: { id: true } })
}

export function findOfficialMinutesSnapshots(tx: Tx) {
  return tx.meetingMinutes.findMany({
    where: { status: { in: ["SIGNED", "ARCHIVED"] } },
    select: { id: true, snapshotVersion: true, officialSnapshot: true },
  })
}

export async function emitActionNotices(tx: Tx, data: NotificationEmission[]) {
  await emit(tx, data)
}
