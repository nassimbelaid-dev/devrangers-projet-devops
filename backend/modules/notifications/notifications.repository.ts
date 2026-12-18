import type { NotificationKind, Prisma } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type {
  ListNotificationsQuery,
  NotificationTarget,
} from "./notifications.dto"

const notificationSelect = {
  id: true,
  kind: true,
  category: true,
  priority: true,
  title: true,
  preview: true,
  detail: true,
  context: true,
  senderName: true,
  createdAt: true,
  readAt: true,
  archivedAt: true,
  targetType: true,
  targetId: true,
  titleKey: true,
  messageKey: true,
  templateValues: true,
} satisfies Prisma.NotificationSelect

export type NotificationRow = Prisma.NotificationGetPayload<{
  select: typeof notificationSelect
}>

const orderBy = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.NotificationOrderByWithRelationInput[]

function personalWhere(accountId: string) {
  return { recipientAccountId: accountId, deletedAt: null }
}

function currentUnreadWhere(accountId: string) {
  return { ...personalWhere(accountId), archivedAt: null, readAt: null }
}

export async function findNotificationsPage(
  db: DbClient,
  accountId: string,
  query: ListNotificationsQuery,
  domain?: { type: NotificationTarget["type"]; kinds: NotificationKind[] }
) {
  const where: Prisma.NotificationWhereInput = {
    ...personalWhere(accountId),
    archivedAt: query.view === "inbox" ? null : { not: null },
    ...(query.read === undefined
      ? {}
      : { readAt: query.read ? { not: null } : null }),
    category: query.category,
    ...(domain && { targetType: domain.type, kind: { in: domain.kinds } }),
  }
  const total = await db.notification.count({ where })
  // Évite un OFFSET hors de la plage acceptée par Prisma pour les pages très élevées.
  if (query.page > Math.ceil(total / query.pageSize)) return { rows: [], total }
  const rows = await db.notification.findMany({
    where,
    orderBy,
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
    select: notificationSelect,
  })
  return { rows, total }
}

export function findPersonalNotification(
  db: DbClient,
  accountId: string,
  id: string
) {
  return db.notification.findFirst({
    where: { id, ...personalWhere(accountId) },
    select: notificationSelect,
  })
}

export function findCurrentNotifications(
  db: DbClient,
  accountId: string,
  limit: number
) {
  return db.notification.findMany({
    where: { ...personalWhere(accountId), archivedAt: null },
    orderBy,
    take: limit,
    select: notificationSelect,
  })
}

export function countCurrentUnread(db: DbClient, accountId: string) {
  return db.notification.count({ where: currentUnreadWhere(accountId) })
}

export function updatePersonalNotification(
  tx: Tx,
  accountId: string,
  id: string,
  data: { readAt?: Date | null; archivedAt?: Date | null; deletedAt?: Date }
) {
  return tx.notification.update({
    where: { id, ...personalWhere(accountId) },
    data,
    select: notificationSelect,
  })
}

export function markCurrentNotificationsRead(
  tx: Tx,
  accountId: string,
  now: Date
) {
  return tx.notification.updateMany({
    where: currentUnreadWhere(accountId),
    data: { readAt: now },
  })
}

export function insertNotifications(
  tx: Tx,
  data: Prisma.NotificationCreateManyInput[]
) {
  return tx.notification.createMany({ data, skipDuplicates: true })
}

export async function notificationTargetExists(
  db: DbClient,
  target: NotificationTarget
) {
  const lookup = { where: { id: target.id }, select: { id: true } } as const
  switch (target.type) {
    case "MEETING":
      return !!(await db.meeting.findUnique(lookup))
    case "AGENDA":
      return !!(await db.agendaProposal.findUnique(lookup))
    case "DECISION":
      return !!(await db.decision.findUnique(lookup))
    case "BALLOT":
      return !!(await db.ballot.findUnique(lookup))
    case "ACTION":
      return !!(await db.committeeAction.findUnique(lookup))
    case "MINUTES":
      return !!(await db.meetingMinutes.findUnique(lookup))
  }
}
