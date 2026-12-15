import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { meetingInboxQuerySchema } from "@backend/modules/meetings/meetings.dto"
import { listMeetingNotices } from "@backend/modules/meetings/meetings.service"

const handleGET = protectedHandler(
  { capability: "notifications.self" },
  async ({ actor, request }) => {
    const params = new URL(request.url).searchParams
    const raw = Object.fromEntries(params)
    if (params.size !== Object.keys(raw).length) throw Errors.validation()
    const { page } = meetingInboxQuerySchema.parse(raw)
    return listMeetingNotices(actor, page)
  }
)

export function GET(request: Request) {
  return handleGET(request)
}
