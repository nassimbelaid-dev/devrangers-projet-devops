import { protectedHandler } from "@backend/http/handler"

import {
  actionIdSchema,
  updateActionStatusSchema,
} from "@backend/modules/actions/actions.dto"
import { updateActionStatus } from "@backend/modules/actions/actions.service"

const handlePATCH = protectedHandler(
  { body: updateActionStatusSchema },
  async ({ actor, params, body }) => ({
    data: await updateActionStatus(
      actor,
      actionIdSchema.parse(params.id),
      body.status
    ),
  })
)

export function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePATCH(request, context)
}
