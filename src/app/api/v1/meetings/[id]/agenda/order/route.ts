import { protectedHandler } from "@backend/http/handler"

import {
  meetingIdSchema,
  reorderAgendaSchema,
} from "@backend/modules/agenda/agenda.dto"
import { reorderOfficialAgenda } from "@backend/modules/agenda/agenda.service"

const handlePUT = protectedHandler(
  { capability: "agenda.review", body: reorderAgendaSchema },
  async ({ params, actor, body }) => {
    const meetingId = meetingIdSchema.parse(params.id)
    const agenda = await reorderOfficialAgenda(actor, meetingId, body)
    return {
      status: 200,
      data: agenda,
    }
  }
)

export function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePUT(request, context)
}
