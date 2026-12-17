import { protectedHandler } from "@backend/http/handler"

import {
  actionIdSchema,
  moveActionSchema,
} from "@backend/modules/actions/actions.dto"
import { moveAction } from "@backend/modules/actions/actions.service"

export const POST = protectedHandler(
  { body: moveActionSchema },
  async ({ actor, params, body }) => ({
    data: await moveAction(actor, actionIdSchema.parse(params.id), body),
  })
)
