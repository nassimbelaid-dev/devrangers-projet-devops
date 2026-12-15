import { protectedHandler } from "@backend/http/handler"

import { meetingIdSchema } from "@backend/modules/meetings/meetings.dto"
import { startMeeting } from "@backend/modules/meetings/meetings.service"

const handlePOST = protectedHandler(
  { capability: "meetings.run" },
  async ({ params, actor }) => {
    const id = meetingIdSchema.parse(params.id)
    const meeting = await startMeeting(actor, id)
    return {
      status: 200,
      data: meeting,
    }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
