import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import {
  ACTION_MAX_BODY_BYTES,
  actionIdSchema,
  updateActionSchema,
} from "@backend/modules/actions/actions.dto"
import {
  deleteAction,
  getAction,
  updateAction,
} from "@backend/modules/actions/actions.service"

const handleGET = protectedHandler({}, async ({ actor, params }) => ({
  data: await getAction(actor, actionIdSchema.parse(params.id)),
}))

const handlePATCH = protectedHandler(
  { body: updateActionSchema, maxBodyBytes: ACTION_MAX_BODY_BYTES },
  async ({ actor, params, body }) => ({
    data: await updateAction(actor, actionIdSchema.parse(params.id), body),
  })
)

const handleDELETE = protectedHandler(
  {},
  async ({ actor, params, request }) => {
    const id = actionIdSchema.parse(params.id)
    if (request.body !== null)
      throw Errors.validation("La suppression ne prend aucun corps.")
    await deleteAction(actor, id)
    return { status: 204 }
  }
)

type RouteContext = { params: Promise<{ id: string }> }

export function GET(request: Request, context: RouteContext) {
  return handleGET(request, context)
}

export function PATCH(request: Request, context: RouteContext) {
  return handlePATCH(request, context)
}

export function DELETE(request: Request, context: RouteContext) {
  return handleDELETE(request, context)
}
