import { assertEmptyBody, protectedHandler } from "@backend/http/handler"

import {
  emptyNotificationQuerySchema,
  parseNotificationQuery,
} from "@backend/modules/notifications/notifications.dto"
import { markAllNotificationsRead } from "@backend/modules/notifications/notifications.service"

const markAllRead = protectedHandler(
  { capability: "notifications.self" },
  async ({ actor, request }) => {
    parseNotificationQuery(request, emptyNotificationQuerySchema)
    await assertEmptyBody(request, "La lecture groupée ne prend aucun corps.")
    return { data: await markAllNotificationsRead(actor) }
  }
)

export function POST(request: Request) {
  return markAllRead(request)
}
