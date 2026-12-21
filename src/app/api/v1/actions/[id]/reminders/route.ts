import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { actionIdSchema } from "@backend/modules/actions/actions.dto"
import { sendActionReminder } from "@backend/modules/actions/actions.service"

const handlePOST = protectedHandler(
  { capability: "actions.manage" },
  async ({ actor, params, request }) => {
    const id = actionIdSchema.parse(params.id)
    if (request.body !== null)
      throw Errors.validation("L’envoi d’un rappel ne prend aucun corps.")
    await sendActionReminder(actor, id)
    return { status: 204 }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
