import { protectedHandler } from "@backend/http/handler"

import { meetingIdSchema } from "@backend/modules/agenda/agenda.dto"
import { getOfficialAgenda } from "@backend/modules/agenda/agenda.service"

export const GET = protectedHandler(
  { capability: "agenda.readValidated" },
  async ({ params, actor }) => {
    const meetingId = meetingIdSchema.parse(params.id)
    const agenda = await getOfficialAgenda(actor, meetingId)
    return {
      status: 200,
      data: agenda,
    }
  }
)
