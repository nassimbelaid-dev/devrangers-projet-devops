import { protectedHandler } from "@backend/http/handler"

import {
  createMeetingSchema,
  listMeetingsQuerySchema,
} from "@backend/modules/meetings/meetings.dto"
import {
  createMeeting,
  listMeetings,
} from "@backend/modules/meetings/meetings.service"

export const GET = protectedHandler({}, async ({ request, actor }) => {
  const raw = Object.fromEntries(new URL(request.url).searchParams.entries())
  const query = listMeetingsQuerySchema.parse(raw)
  const result = await listMeetings(actor, query)
  return {
    status: 200,
    data: result.data,
    page: result.page,
  }
})

export const POST = protectedHandler(
  { capability: "meetings.manage", body: createMeetingSchema },
  async ({ actor, body }) => {
    const meeting = await createMeeting(actor, body)
    return {
      status: 201,
      data: meeting,
    }
  }
)
