import { protectedHandler } from "@backend/http/handler"

import { listArchivesQuerySchema } from "@backend/modules/archives/archives.dto"
import { listArchives } from "@backend/modules/archives/archives.service"

export const GET = protectedHandler({}, async ({ request, actor }) => {
  const raw = Object.fromEntries(new URL(request.url).searchParams.entries())
  const query = listArchivesQuerySchema.parse(raw)
  const result = await listArchives(actor, query)
  return { status: 200, data: result.data, page: result.page }
})
