import { protectedHandler } from "@backend/http/handler"

import {
  listNotificationsQuerySchema,
  parseNotificationQuery,
} from "@backend/modules/notifications/notifications.dto"
import { listNotifications } from "@backend/modules/notifications/notifications.service"

const list = protectedHandler(
  { capability: "notifications.self" },
  async ({ request, actor }) =>
    listNotifications(
      actor,
      parseNotificationQuery(request, listNotificationsQuerySchema)
    )
)

export function GET(request: Request) {
  return list(request)
}
