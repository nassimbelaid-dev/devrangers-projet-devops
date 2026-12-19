import { protectedHandler } from "@backend/http/handler"

import {
  minutesIdSchema,
  signMinutesSchema,
} from "@backend/modules/minutes/minutes.dto"
import { signMinutes } from "@backend/modules/minutes/minutes.service"

export const POST = protectedHandler(
  { capability: "minutes.review", body: signMinutesSchema },
  async ({ params, actor, body }) => {
    const id = minutesIdSchema.parse(params.id)
    const data = await signMinutes(actor, id, body)
    return { status: 200, data }
  }
)
