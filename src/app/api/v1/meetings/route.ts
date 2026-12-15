import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import {
  createMeetingSchema,
  listMeetingsQuerySchema,
} from "@backend/modules/meetings/meetings.dto"
import {
  createMeeting,
  listMeetings,
} from "@backend/modules/meetings/meetings.service"

const handleGET = protectedHandler({}, async ({ request, actor }) => {
  const params = new URL(request.url).searchParams
  const raw = Object.fromEntries(params)
  if (params.size !== Object.keys(raw).length) throw Errors.validation()
  const query = listMeetingsQuerySchema.parse(raw)
  const result = await listMeetings(actor, query)
  return {
    status: 200,
    data: result.data,
    page: result.page,
  }
})

const handlePOST = protectedHandler(
  { capability: "meetings.manage", body: createMeetingSchema },
  async ({ actor, body }) => {
    const meeting = await createMeeting(actor, body)
    return {
      status: 201,
      data: meeting,
    }
  }
)

export function GET(request: Request) {
  return handleGET(request)
}

export function POST(request: Request) {
  return handlePOST(request)
}
