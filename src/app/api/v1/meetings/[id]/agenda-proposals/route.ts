import { protectedHandler } from "@backend/http/handler"

import {
  createAgendaProposalSchema,
  meetingIdSchema,
} from "@backend/modules/agenda/agenda.dto"
import { createAgendaProposal } from "@backend/modules/agenda/agenda.service"

const handlePOST = protectedHandler(
  { capability: "agenda.propose", body: createAgendaProposalSchema },
  async ({ params, actor, body }) => {
    const meetingId = meetingIdSchema.parse(params.id)
    const proposal = await createAgendaProposal(actor, meetingId, body)
    return {
      status: 201,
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
