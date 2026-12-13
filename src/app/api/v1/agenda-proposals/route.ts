import { protectedHandler } from "@backend/http/handler"

import { listAgendaProposalsQuerySchema } from "@backend/modules/agenda/agenda.dto"
import { listAgendaProposals } from "@backend/modules/agenda/agenda.service"

const handleGET = protectedHandler(
  { capability: "agenda.readValidated" },
  async ({ request, actor }) => {
    const raw = Object.fromEntries(new URL(request.url).searchParams.entries())
    const query = listAgendaProposalsQuerySchema.parse(raw)
    const result = await listAgendaProposals(actor, query)
    return {
      status: 200,
      data: result.data,
      page: result.page,
    }
  }
)

export function GET(request: Request) {
  return handleGET(request)
}
