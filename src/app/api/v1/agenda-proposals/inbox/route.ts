import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { agendaInboxQuerySchema } from "@backend/modules/agenda/agenda.dto"
import { listAgendaNotices } from "@backend/modules/agenda/agenda.service"

const handleGET = protectedHandler(
  { capability: "notifications.self" },
  async ({ request, actor }) => {
    const params = new URL(request.url).searchParams
    const raw = Object.fromEntries(params)
    if (params.size !== Object.keys(raw).length) throw Errors.validation()
    const { page } = agendaInboxQuerySchema.parse(raw)
    return listAgendaNotices(actor, page)
  }
)

export function GET(request: Request) {
  return handleGET(request)
}
