import { protectedHandler } from "@backend/http/handler"

import {
  decisionIdForBallotSchema,
  openBallotSchema,
} from "@backend/modules/deliberations/ballots.dto"
import { openBallot } from "@backend/modules/deliberations/ballots.service"

const handlePOST = protectedHandler(
  { capability: "decisions.manage", body: openBallotSchema },
  async ({ params, actor, body }) => {
    const decisionId = decisionIdForBallotSchema.parse(params.id)
    const ballot = await openBallot(actor, decisionId, body)
    return {
      status: 201,
      data: ballot,
    }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
