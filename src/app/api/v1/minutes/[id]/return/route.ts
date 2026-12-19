import { protectedHandler } from "@backend/http/handler"

import {
  minutesIdSchema,
  returnMinutesSchema,
} from "@backend/modules/minutes/minutes.dto"
import { returnMinutes } from "@backend/modules/minutes/minutes.service"

export const POST = protectedHandler(
  {
    capability: "minutes.review",
    body: returnMinutesSchema,
    maxBodyBytes: 32 * 1024,
  },
  async ({ params, actor, body }) => {
    const id = minutesIdSchema.parse(params.id)
    const data = await returnMinutes(actor, id, body)
    return { status: 200, data }
  }
)
