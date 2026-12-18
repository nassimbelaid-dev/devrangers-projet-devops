import { protectedHandler } from "@backend/http/handler"

import { kanbanQuerySchema } from "@backend/modules/actions/actions.dto"
import { getActionKanban } from "@backend/modules/actions/actions.service"

const handleGET = protectedHandler({}, async ({ request, actor }) => {
  kanbanQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams))
  return { data: await getActionKanban(actor) }
})

export function GET(request: Request) {
  return handleGET(request)
}
