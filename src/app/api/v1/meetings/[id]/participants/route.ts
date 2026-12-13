import { protectedHandler } from "@backend/http/handler"

import {
  meetingIdSchema,
  replaceParticipantsSchema,
} from "@backend/modules/meetings/meetings.dto"
import { replaceParticipants } from "@backend/modules/meetings/meetings.service"

const handlePUT = protectedHandler(
  { capability: "meetings.manage", body: replaceParticipantsSchema },
  async ({ params, actor, body }) => {
    const id = meetingIdSchema.parse(params.id)
    const meeting = await replaceParticipants(actor, id, body)
    return {
      status: 200,
      data: meeting,
    }
  }
)

export function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePUT(request, context)
}
