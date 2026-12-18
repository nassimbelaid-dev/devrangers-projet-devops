import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { decisionsInboxQuerySchema } from "@backend/modules/deliberations/decisions.dto"
import { listDecisionNotices } from "@backend/modules/deliberations/decisions.service"

const handleGET = protectedHandler(
  { capability: "notifications.self" },
  async ({ request, actor }) => {
    const params = new URL(request.url).searchParams
    const raw = Object.fromEntries(params)
    if (params.size !== Object.keys(raw).length) throw Errors.validation()
    const { page } = decisionsInboxQuerySchema.parse(raw)
    return listDecisionNotices(actor, page)
  }
)

export function GET(request: Request) {
  return handleGET(request)
}
