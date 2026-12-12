import { protectedHandler } from "@backend/http/handler"

import {
  committeeIdSchema,
  updateSeatSchema,
} from "@backend/modules/committee/committee.dto"
import { updateSeat } from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** PATCH /api/v1/seats/{id} — Modification d'un siège (ADMIN). */
const handlePATCH = protectedHandler(
  { body: updateSeatSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const id = committeeIdSchema.parse(params.id)
    const seat = await updateSeat(actor, id, body)
    return { data: seat }
  }
)

type IdContext = { params: Promise<{ id: string }> }

export function PATCH(request: Request, context: IdContext) {
  return handlePATCH(request, context)
}
