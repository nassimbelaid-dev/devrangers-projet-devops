import { protectedHandler } from "@backend/http/handler"

import {
  meetingIdSchema,
  updateAttendanceSchema,
} from "@backend/modules/meetings/meetings.dto"
import { updateAttendance } from "@backend/modules/meetings/meetings.service"

const handlePATCH = protectedHandler(
  { capability: "attendance.manage", body: updateAttendanceSchema },
  async ({ params, actor, body }) => {
    const id = meetingIdSchema.parse(params.id)
    const meeting = await updateAttendance(actor, id, body)
    return {
      status: 200,
      data: meeting,
    }
  }
)

export function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePATCH(request, context)
}
