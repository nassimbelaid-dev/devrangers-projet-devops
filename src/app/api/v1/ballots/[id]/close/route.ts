import { protectedHandler } from "@backend/http/handler"

import { ballotIdSchema } from "@backend/modules/deliberations/ballots.dto"
import { closeBallot } from "@backend/modules/deliberations/ballots.service"

export const POST = protectedHandler(
  { capability: "decisions.manage" },
  async ({ params, actor }) => {
    const ballotId = ballotIdSchema.parse(params.id)
    const ballot = await closeBallot(actor, ballotId)
    return {
      status: 200,
      data: ballot,
    }
  }
)
