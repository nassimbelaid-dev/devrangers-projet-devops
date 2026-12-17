import { protectedHandler } from "@backend/http/handler"

import { ballotIdSchema } from "@backend/modules/deliberations/ballots.dto"
import { getBallot } from "@backend/modules/deliberations/ballots.service"

export const GET = protectedHandler({}, async ({ params, actor }) => {
  const ballotId = ballotIdSchema.parse(params.id)
  const ballot = await getBallot(actor, ballotId)
  return {
    status: 200,
    data: ballot,
  }
})
