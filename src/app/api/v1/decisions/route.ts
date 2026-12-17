import { protectedHandler } from "@backend/http/handler"

import { listDecisionsQuerySchema } from "@backend/modules/deliberations/decisions.dto"
import { listDecisions } from "@backend/modules/deliberations/decisions.service"

export const GET = protectedHandler({}, async ({ request, actor }) => {
  const raw = Object.fromEntries(new URL(request.url).searchParams.entries())
  const query = listDecisionsQuerySchema.parse(raw)
  const result = await listDecisions(actor, query)
  return {
    status: 200,
    data: result.data,
    page: result.page,
  }
})
