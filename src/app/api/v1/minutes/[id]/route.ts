import { protectedHandler } from "@backend/http/handler"

import {
  minutesIdSchema,
  minutesTextBodyLimit,
  updateMinutesSchema,
} from "@backend/modules/minutes/minutes.dto"
import {
  getMinutes,
  updateMinutes,
} from "@backend/modules/minutes/minutes.service"

export const GET = protectedHandler({}, async ({ params, actor }) => {
  const id = minutesIdSchema.parse(params.id)
  const data = await getMinutes(actor, id)
  return { status: 200, data }
})

export const PATCH = protectedHandler(
  {
    capability: "minutes.draft",
    body: updateMinutesSchema,
    maxBodyBytes: minutesTextBodyLimit,
  },
  async ({ params, actor, body }) => {
    const id = minutesIdSchema.parse(params.id)
    const data = await updateMinutes(actor, id, body)
    return { status: 200, data }
  }
)
