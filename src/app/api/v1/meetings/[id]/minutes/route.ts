import { protectedHandler } from "@backend/http/handler"

import {
  createMinutesSchema,
  meetingIdForMinutesSchema,
} from "@backend/modules/minutes/minutes.dto"
import { createMinutes } from "@backend/modules/minutes/minutes.service"

export const POST = protectedHandler(
  { capability: "minutes.draft", body: createMinutesSchema },
  async ({ params, actor, body }) => {
    const meetingId = meetingIdForMinutesSchema.parse(params.id)
    const data = await createMinutes(actor, meetingId, body)
    return { status: 201, data }
  }
)
