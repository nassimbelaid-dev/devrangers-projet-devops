import { protectedHandler } from "@backend/http/handler"

import {
  proposalIdSchema,
  reviewAgendaProposalSchema,
} from "@backend/modules/agenda/agenda.dto"
import { reviewAgendaProposal } from "@backend/modules/agenda/agenda.service"

const handlePOST = protectedHandler(
  { capability: "agenda.review", body: reviewAgendaProposalSchema },
  async ({ params, actor, body }) => {
    const proposalId = proposalIdSchema.parse(params.id)
    const proposal = await reviewAgendaProposal(actor, proposalId, body)
    return {
      status: 200,
      data: proposal,
    }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
