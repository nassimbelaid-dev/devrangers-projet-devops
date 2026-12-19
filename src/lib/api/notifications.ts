import type {
  ListNotificationsQuery,
  NotificationDetailDto,
  NotificationDto,
  NotificationSummaryDto,
  NotificationTarget,
  UpdateNotificationInput,
} from "@backend/modules/notifications/notifications.dto"

import { apiPageRequest, apiRequest } from "./client"

export type {
  NotificationDetailDto,
  NotificationDto,
  NotificationSummaryDto,
  NotificationTarget,
  UpdateNotificationInput,
}

const root = "/notifications"
const itemPath = (id: string) => `${root}/${encodeURIComponent(id)}` as const

export function listNotifications(
  query: Partial<ListNotificationsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return apiPageRequest<NotificationDto>(
    params.size ? `${root}?${params}` : root,
    { signal }
  )
}

export async function listNotificationView(
  view: ListNotificationsQuery["view"],
  signal: AbortSignal
) {
  const first = await listNotifications({ view, pageSize: 100 }, signal)
  const items = new Map(first.data.map((item) => [item.id, item]))
  const pageCount = Math.ceil(first.page.total / first.page.size)
  for (let page = 2; page <= pageCount; page++) {
    const { data } = await listNotifications(
      { view, page, pageSize: first.page.size },
      signal
    )
    for (const item of data) items.set(item.id, item)
  }
  return { items: [...items.values()], total: first.page.total }
}

export const getNotification = (id: string, signal?: AbortSignal) =>
  apiRequest<NotificationDetailDto>(itemPath(id), { signal })

export const getNotificationSummary = (signal?: AbortSignal) =>
  apiRequest<NotificationSummaryDto>(`${root}/summary`, { signal })

export const updateNotification = (id: string, json: UpdateNotificationInput) =>
  apiRequest<NotificationDetailDto>(itemPath(id), { method: "PATCH", json })

export const markAllNotificationsRead = () =>
  apiRequest<NotificationSummaryDto>(`${root}/mark-all-read`, {
    method: "POST",
  })
