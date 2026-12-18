import { protectedHandler } from "@backend/http/handler"

import {
  ballotIdSchema,
  updateBallotThresholdsSchema,
} from "@backend/modules/deliberations/ballots.dto"
import { updateBallotThresholds } from "@backend/modules/deliberations/ballots.service"

const handlePATCH = protectedHandler(
  { capability: "decisions.manage", body: updateBallotThresholdsSchema },
  async ({ params, actor, body }) => {
    const ballotId = ballotIdSchema.parse(params.id)
    const ballot = await updateBallotThresholds(actor, ballotId, body)
    return {
      status: 200,
      data: ballot,
    }
  }
)

export function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePATCH(request, context)
}
