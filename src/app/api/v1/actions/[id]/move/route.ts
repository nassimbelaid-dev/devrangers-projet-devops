import { protectedHandler } from "@backend/http/handler"

import {
  actionIdSchema,
  moveActionSchema,
} from "@backend/modules/actions/actions.dto"
import { moveAction } from "@backend/modules/actions/actions.service"

const handlePOST = protectedHandler(
  { body: moveActionSchema },
  async ({ actor, params, body }) => ({
    data: await moveAction(actor, actionIdSchema.parse(params.id), body),
  })
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
