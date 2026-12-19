import { protectedHandler } from "@backend/http/handler"

import { minutesIdSchema } from "@backend/modules/minutes/minutes.dto"
import { submitMinutes } from "@backend/modules/minutes/minutes.service"

export const POST = protectedHandler(
  { capability: "minutes.draft" },
  async ({ params, actor }) => {
    const id = minutesIdSchema.parse(params.id)
    const data = await submitMinutes(actor, id)
    return { status: 200, data }
  }
)
