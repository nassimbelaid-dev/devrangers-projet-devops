import { assertEmptyBody, protectedHandler } from "@backend/http/handler"

import {
  emptyNotificationQuerySchema,
  notificationIdSchema,
  parseNotificationQuery,
  updateNotificationSchema,
} from "@backend/modules/notifications/notifications.dto"
import {
  getNotification,
  updateNotification,
  withdrawNotification,
} from "@backend/modules/notifications/notifications.service"

const detail = protectedHandler(
  { capability: "notifications.self" },
  async ({ actor, params, request }) => {
    parseNotificationQuery(request, emptyNotificationQuerySchema)
    return {
      data: await getNotification(actor, notificationIdSchema.parse(params.id)),
    }
  }
)

const update = protectedHandler(
  { capability: "notifications.self", body: updateNotificationSchema },
  async ({ actor, params, request, body }) => {
    parseNotificationQuery(request, emptyNotificationQuerySchema)
    return {
      data: await updateNotification(
        actor,
        notificationIdSchema.parse(params.id),
        body
      ),
    }
  }
)

const withdraw = protectedHandler(
  { capability: "notifications.self" },
  async ({ actor, params, request }) => {
    parseNotificationQuery(request, emptyNotificationQuerySchema)
    const id = notificationIdSchema.parse(params.id)
    await assertEmptyBody(request, "Le retrait ne prend aucun corps.")
    await withdrawNotification(actor, id)
    return { status: 204 }
  }
)

type NotificationRouteContext = { params: Promise<{ id: string }> }

export function GET(request: Request, context: NotificationRouteContext) {
  return detail(request, context)
}

export function PATCH(request: Request, context: NotificationRouteContext) {
  return update(request, context)
}

export function DELETE(request: Request, context: NotificationRouteContext) {
  return withdraw(request, context)
}
