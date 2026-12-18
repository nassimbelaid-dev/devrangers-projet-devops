import { protectedHandler } from "@backend/http/handler"

import {
  emptyNotificationQuerySchema,
  parseNotificationQuery,
} from "@backend/modules/notifications/notifications.dto"
import { getNotificationSummary } from "@backend/modules/notifications/notifications.service"

const summary = protectedHandler(
  { capability: "notifications.self" },
  async ({ actor, request }) => {
    parseNotificationQuery(request, emptyNotificationQuerySchema)
    return { data: await getNotificationSummary(actor) }
  }
)

export function GET(request: Request) {
  return summary(request)
}
