import { protectedHandler } from "@backend/http/handler"

import { meetingIdSchema } from "@backend/modules/meetings/meetings.dto"
import { cancelMeeting } from "@backend/modules/meetings/meetings.service"

export const POST = protectedHandler(
  { capability: "meetings.manage" },
  async ({ params, actor }) => {
    const id = meetingIdSchema.parse(params.id)
    const meeting = await cancelMeeting(actor, id)
    return {
      status: 200,
      data: meeting,
    }
  }
)
