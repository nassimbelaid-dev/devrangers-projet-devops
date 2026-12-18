import { protectedHandler } from "@backend/http/handler"

import { ballotIdSchema } from "@backend/modules/deliberations/ballots.dto"
import { getBallot } from "@backend/modules/deliberations/ballots.service"

const handleGET = protectedHandler({}, async ({ params, actor }) => {
  const ballotId = ballotIdSchema.parse(params.id)
  const ballot = await getBallot(actor, ballotId)
  return {
    status: 200,
    data: ballot,
  }
})

export function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleGET(request, context)
}
