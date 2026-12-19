import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  ListNotificationsQuery,
  NotificationDetailDto,
  NotificationDto,
  NotificationSummaryDto,
  UpdateNotificationInput,
} from "./notifications.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import { canReadNotificationTarget } from "./notifications.access"
import * as repository from "./notifications.repository"

const RECENT_LIMIT = 5

function project(tx: Tx, actor: Actor) {
  const visibility = new Map<string, Promise<boolean>>()

  return async (
    row: repository.NotificationRow
  ): Promise<NotificationDetailDto> => {
    const target =
      row.targetType && row.targetId
        ? { type: row.targetType, id: row.targetId }
        : null
    let visible = true
    if (target) {
      const key = `${target.type}:${target.id}`
      const access =
        visibility.get(key) ?? canReadNotificationTarget(tx, actor, target)
      visibility.set(key, access)
      visible = await access
    }

    return {
      id: row.id,
      kind: row.kind,
      category: row.category,
      priority: row.priority,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt?.toISOString() ?? null,
      archivedAt: row.archivedAt?.toISOString() ?? null,
      target: visible ? target : null,
      title: visible ? row.title : "Notification interne",
      preview: visible
        ? row.preview
        : "La cible de cette notification n’est plus accessible.",
      detail: visible
        ? row.detail
        : "La cible de cette notification n’est plus accessible.",
      context: visible ? row.context : "",
      senderName: visible ? row.senderName : null,
      titleKey: visible ? row.titleKey : null,
      messageKey: visible ? row.messageKey : null,
      templateValues: visible ? row.templateValues : null,
    }
  }
}

function toListItem({
  detail: _detail,
  context: _context,
  ...item
}: NotificationDetailDto): NotificationDto {
  return item
}

async function projectList(
  tx: Tx,
  actor: Actor,
  rows: repository.NotificationRow[]
): Promise<NotificationDto[]> {
  return (await Promise.all(rows.map(project(tx, actor)))).map(toListItem)
}

async function requireNotification(tx: Tx, accountId: string, id: string) {
  const row = await repository.findPersonalNotification(tx, accountId, id)
  if (!row) throw Errors.notFound()
  return row
}

function readPersonal<T>(
  actor: Actor,
  work: (tx: Tx, current: Actor) => Promise<T>
) {
  requireCapability(actor, "notifications.self")
  return readDb.$transaction(
    async (tx) => work(tx, await revalidateActor(tx, actor)),
    {
      isolationLevel: "RepeatableRead",
    }
  )
}

function writePersonal<T>(
  actor: Actor,
  work: (tx: Tx, current: Actor) => Promise<T>
) {
  requireCapability(actor, "notifications.self")
  return runInCommitteeTransaction(async (tx) =>
    work(tx, await revalidateActor(tx, actor))
  )
}

export function listNotifications(actor: Actor, query: ListNotificationsQuery) {
  return readPersonal(actor, async (tx, current) => {
    const { rows, total } = await repository.findNotificationsPage(
      tx,
      current.accountId,
      query
    )
    return {
      data: await projectList(tx, current, rows),
      page: { number: query.page, size: query.pageSize, total },
    }
  })
}

const domainNoticeKinds = {
  MEETING: ["CONVOCATION", "REUNION_MODIFIEE", "REUNION_ANNULEE"],
  AGENDA: ["PROPOSITION_AGENDA", "REVUE_AGENDA"],
  DECISION: ["AVIS_DECISION"],
} satisfies Record<string, NotificationDto["kind"][]>

export function listDomainNotices(
  actor: Actor,
  type: keyof typeof domainNoticeKinds,
  page: number
) {
  return readPersonal(actor, async (tx, current) => {
    const size = 25
    const { rows, total } = await repository.findNotificationsPage(
      tx,
      current.accountId,
      { view: "inbox", page, pageSize: size },
      { type, kinds: domainNoticeKinds[type] }
    )
    const data = await Promise.all(rows.map(project(tx, current)))
    return {
      data: data.map(({ id, target, title, detail, createdAt }) => ({
        id,
        targetId: target?.id ?? null,
        title,
        detail,
        createdAt,
      })),
      page: { number: page, size, total },
    }
  })
}

export function getNotification(actor: Actor, id: string) {
  return readPersonal(actor, async (tx, current) =>
    project(tx, current)(await requireNotification(tx, current.accountId, id))
  )
}

export async function readCurrentNotificationSummary(tx: Tx, actor: Actor) {
  requireCapability(actor, "notifications.self")
  const [unreadCount, rows] = await Promise.all([
    repository.countCurrentUnread(tx, actor.accountId),
    repository.findCurrentNotifications(tx, actor.accountId, RECENT_LIMIT),
  ])
  return {
    unreadCount,
    recent: await Promise.all(rows.map(project(tx, actor))),
  }
}

async function summarize(
  tx: Tx,
  actor: Actor
): Promise<NotificationSummaryDto> {
  const { unreadCount, recent } = await readCurrentNotificationSummary(
    tx,
    actor
  )
  return { unreadCount, recent: recent.map(toListItem) }
}

export function getNotificationSummary(actor: Actor) {
  return readPersonal(actor, summarize)
}

export function updateNotification(
  actor: Actor,
  id: string,
  input: UpdateNotificationInput
) {
  return writePersonal(actor, async (tx, current) => {
    const row = await requireNotification(tx, current.accountId, id)
    const now = new Date()
    const data: { readAt?: Date | null; archivedAt?: Date | null } = {}
    if (input.read !== undefined && input.read !== Boolean(row.readAt)) {
      data.readAt = input.read ? now : null
    }
    if (
      input.archived !== undefined &&
      input.archived !== Boolean(row.archivedAt)
    ) {
      data.archivedAt = input.archived ? now : null
    }
    const updated = Object.keys(data).length
      ? await repository.updatePersonalNotification(
          tx,
          current.accountId,
          id,
          data
        )
      : row
    return project(tx, current)(updated)
  })
}

export function markAllNotificationsRead(actor: Actor) {
  return writePersonal(actor, async (tx, current) => {
    await repository.markCurrentNotificationsRead(
      tx,
      current.accountId,
      new Date()
    )
    return summarize(tx, current)
  })
}

export function withdrawNotification(actor: Actor, id: string) {
  return writePersonal(actor, async (tx, current) => {
    await requireNotification(tx, current.accountId, id)
    await repository.updatePersonalNotification(tx, current.accountId, id, {
      deletedAt: new Date(),
    })
  })
}
