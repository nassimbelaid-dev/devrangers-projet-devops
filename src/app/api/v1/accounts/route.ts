import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import {
  accountsQuerySchema,
  createAccountSchema,
} from "@backend/modules/accounts/accounts.dto"
import {
  createAccount,
  listAccounts,
} from "@backend/modules/accounts/accounts.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const handleGET = protectedHandler(
  { capability: "accounts.administer" },
  async ({ actor, request }) => {
    const params = new URL(request.url).searchParams
    const query = Object.fromEntries(params)
    if (params.size !== Object.keys(query).length) throw Errors.validation()
    return listAccounts(actor, accountsQuerySchema.parse(query))
  }
)

const handlePOST = protectedHandler(
  { capability: "accounts.administer", body: createAccountSchema },
  async ({ actor, body }) => ({
    status: 201,
    data: await createAccount(actor, body),
  })
)

export function GET(request: Request) {
  return handleGET(request)
}

export function POST(request: Request) {
  return handlePOST(request)
}
