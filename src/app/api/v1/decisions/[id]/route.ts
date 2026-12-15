import { protectedHandler } from "@backend/http/handler"

import { decisionIdSchema } from "@backend/modules/deliberations/decisions.dto"
import { getDecision } from "@backend/modules/deliberations/decisions.service"

export const GET = protectedHandler({}, async ({ params, actor }) => {
  const decisionId = decisionIdSchema.parse(params.id)
  const decision = await getDecision(actor, decisionId)
  return {
    status: 200,
    data: decision,
  }
})
