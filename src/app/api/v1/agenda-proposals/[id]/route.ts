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

export const GET = protectedHandler(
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

export const PATCH = protectedHandler(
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

export const DELETE = protectedHandler(
  { capability: "agenda.propose" },
  async ({ params, actor }) => {
    const proposalId = proposalIdSchema.parse(params.id)
    await deleteAgendaProposal(actor, proposalId)
    return {
      status: 204,
    }
  }
)
