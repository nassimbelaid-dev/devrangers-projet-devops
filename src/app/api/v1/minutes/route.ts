import { protectedHandler } from "@backend/http/handler"

import { listMinutesQuerySchema } from "@backend/modules/minutes/minutes.dto"
import { listMinutes } from "@backend/modules/minutes/minutes.service"

export const GET = protectedHandler({}, async ({ request, actor }) => {
  const raw = Object.fromEntries(new URL(request.url).searchParams.entries())
  const query = listMinutesQuerySchema.parse(raw)
  const result = await listMinutes(actor, query)
  return { status: 200, data: result.data, page: result.page }
})
