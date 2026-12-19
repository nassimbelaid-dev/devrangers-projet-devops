import { protectedHandler } from "@backend/http/handler"

import { minutesIdSchema } from "@backend/modules/minutes/minutes.dto"
import { archiveMinutes } from "@backend/modules/minutes/minutes.service"

export const POST = protectedHandler(
  { capability: "archives.archive" },
  async ({ params, actor }) => {
    const id = minutesIdSchema.parse(params.id)
    const data = await archiveMinutes(actor, id)
    return { status: 200, data }
  }
)
