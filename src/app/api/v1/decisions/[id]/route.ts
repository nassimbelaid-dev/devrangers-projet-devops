import { protectedHandler } from "@backend/http/handler"

import { decisionIdSchema } from "@backend/modules/deliberations/decisions.dto"
import { getDecision } from "@backend/modules/deliberations/decisions.service"

const handleGET = protectedHandler({}, async ({ params, actor }) => {
  const decisionId = decisionIdSchema.parse(params.id)
  const decision = await getDecision(actor, decisionId)
  return {
    status: 200,
    data: decision,
  }
})

export function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleGET(request, context)
}
