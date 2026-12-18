import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import {
  ACTION_MAX_BODY_BYTES,
  createActionSchema,
  listActionsQuerySchema,
} from "@backend/modules/actions/actions.dto"
import {
  createAction,
  listActions,
} from "@backend/modules/actions/actions.service"

const handleGET = protectedHandler({}, async ({ request, actor }) => {
  const entries = [...new URL(request.url).searchParams]
  const raw = Object.fromEntries(entries)
  if (entries.length !== Object.keys(raw).length) {
    throw Errors.validation("Un filtre ne peut être fourni qu’une fois.")
  }
  return listActions(actor, listActionsQuerySchema.parse(raw))
})

const handlePOST = protectedHandler(
  { body: createActionSchema, maxBodyBytes: ACTION_MAX_BODY_BYTES },
  async ({ actor, body }) => ({
    status: 201,
    data: await createAction(actor, body),
  })
)

export function GET(request: Request) {
  return handleGET(request)
}

export function POST(request: Request) {
  return handlePOST(request)
}
