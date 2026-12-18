import { protectedHandler } from "@backend/http/handler"

import {
  actionIdSchema,
  updateActionStatusSchema,
} from "@backend/modules/actions/actions.dto"
import { updateActionStatus } from "@backend/modules/actions/actions.service"

export const PATCH = protectedHandler(
  { body: updateActionStatusSchema },
  async ({ actor, params, body }) => ({
    data: await updateActionStatus(
      actor,
      actionIdSchema.parse(params.id),
      body.status
    ),
  })
)
