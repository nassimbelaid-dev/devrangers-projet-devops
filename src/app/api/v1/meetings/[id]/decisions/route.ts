import { protectedHandler } from "@backend/http/handler"

import {
  createDecisionSchema,
  meetingIdSchema,
} from "@backend/modules/deliberations/decisions.dto"
import { createDecision } from "@backend/modules/deliberations/decisions.service"

const handlePOST = protectedHandler(
  { capability: "decisions.manage", body: createDecisionSchema },
  async ({ params, actor, body }) => {
    const meetingId = meetingIdSchema.parse(params.id)
    const decision = await createDecision(actor, meetingId, body)
    return {
      status: 201,
      data: decision,
    }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
