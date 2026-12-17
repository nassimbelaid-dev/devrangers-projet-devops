import { protectedHandler } from "@backend/http/handler"

import { listBallotsQuerySchema } from "@backend/modules/deliberations/ballots.dto"
import { listBallots } from "@backend/modules/deliberations/ballots.service"

export const GET = protectedHandler({}, async ({ request, actor }) => {
  const raw = Object.fromEntries(new URL(request.url).searchParams.entries())
  const query = listBallotsQuerySchema.parse(raw)
  const result = await listBallots(actor, query)
  return {
    status: 200,
    data: result.data,
    page: result.page,
  }
})
