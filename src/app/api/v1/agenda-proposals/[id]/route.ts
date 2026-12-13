import { protectedHandler } from "@backend/http/handler"

import {
  proposalIdSchema,
  updateAgendaProposalSchema,
} from "@backend/modules/agenda/agenda.dto"
import {
  deleteAgendaProposal,
  getAgendaProposal,
  updateAgendaProposal,
} from "@backend/modules/agenda/agenda.service"

const handleGET = protectedHandler(
  { capability: "agenda.readValidated" },
  async ({ params, actor }) => {
    const proposalId = proposalIdSchema.parse(params.id)
    const proposal = await getAgendaProposal(actor, proposalId)
    return {
      status: 200,
      data: proposal,
    }
  }
)

const handlePATCH = protectedHandler(
  { capability: "agenda.propose", body: updateAgendaProposalSchema },
  async ({ params, actor, body }) => {
    const proposalId = proposalIdSchema.parse(params.id)
    const proposal = await updateAgendaProposal(actor, proposalId, body)
    return {
      status: 200,
      data: proposal,
    }
  }
)

const handleDELETE = protectedHandler(
  { capability: "agenda.propose" },
  async ({ params, actor }) => {
    const proposalId = proposalIdSchema.parse(params.id)
    await deleteAgendaProposal(actor, proposalId)
    return {
      status: 204,
    }
  }
)

export function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleGET(request, context)
}

export function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePATCH(request, context)
}

export function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleDELETE(request, context)
}
