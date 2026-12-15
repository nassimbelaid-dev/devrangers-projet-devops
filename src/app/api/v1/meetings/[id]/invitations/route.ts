import { protectedHandler } from "@backend/http/handler"

import { meetingIdSchema } from "@backend/modules/meetings/meetings.dto"
import { sendInvitations } from "@backend/modules/meetings/meetings.service"

const handlePOST = protectedHandler(
  { capability: "meetings.manage" },
  async ({ params, actor }) => {
    const id = meetingIdSchema.parse(params.id)
    const meeting = await sendInvitations(actor, id)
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
