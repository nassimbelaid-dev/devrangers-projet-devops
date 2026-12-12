import { protectedHandler } from "@backend/http/handler"

import {
  accountIdSchema,
  updateAccountSchema,
} from "@backend/modules/accounts/accounts.dto"
import {
  getAccount,
  updateAccount,
} from "@backend/modules/accounts/accounts.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const handleGET = protectedHandler(
  { capability: "accounts.administer" },
  async ({ actor, params }) => ({
    data: await getAccount(actor, accountIdSchema.parse(params.id)),
  })
)

const handlePATCH = protectedHandler(
  { capability: "accounts.administer", body: updateAccountSchema },
  async ({ actor, params, body }) => ({
    data: await updateAccount(actor, accountIdSchema.parse(params.id), body),
  })
)

type IdContext = { params: Promise<{ id: string }> }

export function GET(request: Request, context: IdContext) {
  return handleGET(request, context)
}

export function PATCH(request: Request, context: IdContext) {
  return handlePATCH(request, context)
}
