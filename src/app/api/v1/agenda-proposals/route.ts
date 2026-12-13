import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { listAgendaProposalsQuerySchema } from "@backend/modules/agenda/agenda.dto"
import { listAgendaProposals } from "@backend/modules/agenda/agenda.service"

const handleGET = protectedHandler(
  { capability: "agenda.readValidated" },
  async ({ request, actor }) => {
    const params = new URL(request.url).searchParams
    const raw = Object.fromEntries(params)
    if (params.size !== Object.keys(raw).length) throw Errors.validation()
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
