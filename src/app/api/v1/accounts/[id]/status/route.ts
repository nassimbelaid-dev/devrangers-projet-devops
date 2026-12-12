import { protectedHandler } from "@backend/http/handler"

import {
  accountIdSchema,
  accountStatusSchema,
} from "@backend/modules/accounts/accounts.dto"
import { setAccountStatus } from "@backend/modules/accounts/accounts.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const handlePATCH = protectedHandler(
  { capability: "accounts.administer", body: accountStatusSchema },
  async ({ actor, params, body }) => ({
    data: await setAccountStatus(
      actor,
      accountIdSchema.parse(params.id),
      body.isActive
    ),
  })
)

export function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePATCH(request, context)
}
