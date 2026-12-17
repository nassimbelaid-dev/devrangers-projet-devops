import { protectedHandler } from "@backend/http/handler"

import {
  ballotIdSchema,
  castVoteSchema,
} from "@backend/modules/deliberations/ballots.dto"
import {
  castMyVote,
  retractMyVote,
} from "@backend/modules/deliberations/ballots.service"

export const PUT = protectedHandler(
  { capability: "ballots.vote", body: castVoteSchema },
  async ({ params, actor, body }) => {
    const ballotId = ballotIdSchema.parse(params.id)
    const vote = await castMyVote(actor, ballotId, body)
    return {
      status: 200,
      data: vote,
    }
  }
)

export const DELETE = protectedHandler(
  { capability: "ballots.vote" },
  async ({ params, actor }) => {
    const ballotId = ballotIdSchema.parse(params.id)
    await retractMyVote(actor, ballotId)
    return {
      status: 204,
      data: null,
    }
  }
)
