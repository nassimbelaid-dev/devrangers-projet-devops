import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { listBallotsQuerySchema } from "@backend/modules/deliberations/ballots.dto"
import { listBallots } from "@backend/modules/deliberations/ballots.service"

const handleGET = protectedHandler({}, async ({ request, actor }) => {
  const params = new URL(request.url).searchParams
  const raw = Object.fromEntries(params)
  if (params.size !== Object.keys(raw).length) throw Errors.validation()
  const query = listBallotsQuerySchema.parse(raw)
  const result = await listBallots(actor, query)
  return {
    status: 200,
    data: result.data,
    page: result.page,
  }
})

export function GET(request: Request) {
  return handleGET(request)
}
