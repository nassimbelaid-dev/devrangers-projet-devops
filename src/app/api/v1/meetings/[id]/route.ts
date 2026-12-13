import { protectedHandler } from "@backend/http/handler"

import {
  meetingIdSchema,
  updateMeetingSchema,
} from "@backend/modules/meetings/meetings.dto"
import {
  getMeeting,
  updateMeeting,
} from "@backend/modules/meetings/meetings.service"

const handleGET = protectedHandler({}, async ({ params, actor }) => {
  const id = meetingIdSchema.parse(params.id)
  const meeting = await getMeeting(actor, id)
  return {
    status: 200,
    data: meeting,
  }
})

const handlePATCH = protectedHandler(
  { capability: "meetings.manage", body: updateMeetingSchema },
  async ({ params, actor, body }) => {
    const id = meetingIdSchema.parse(params.id)
    const meeting = await updateMeeting(actor, id, body)
    return {
      status: 200,
      data: meeting,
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
