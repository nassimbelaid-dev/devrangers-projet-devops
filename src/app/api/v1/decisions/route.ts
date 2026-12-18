import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { listDecisionsQuerySchema } from "@backend/modules/deliberations/decisions.dto"
import { listDecisions } from "@backend/modules/deliberations/decisions.service"

const handleGET = protectedHandler({}, async ({ request, actor }) => {
  const params = new URL(request.url).searchParams
  const raw = Object.fromEntries(params)
  if (params.size !== Object.keys(raw).length) throw Errors.validation()
  const query = listDecisionsQuerySchema.parse(raw)
  const result = await listDecisions(actor, query)
  return {
    status: 200,
    data: result.data,
    page: result.page,
  }
})

export function GET(request: Request) {
  return handleGET(request)
}
