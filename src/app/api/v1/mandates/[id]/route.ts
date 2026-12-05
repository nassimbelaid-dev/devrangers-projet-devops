import { protectedHandler } from "@backend/http/handler"

import {
  committeeIdSchema,
  updateMandateSchema,
} from "@backend/modules/committee/committee.dto"
import { updateMandate } from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** PATCH /api/v1/mandates/{id} — Modification autorisée d'un mandat (ADMIN). */
const handlePATCH = protectedHandler(
  { body: updateMandateSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const id = committeeIdSchema.parse(params.id)
    const mandate = await updateMandate(actor, id, body)
    return { data: mandate }
  }
)

type IdContext = { params: Promise<{ id: string }> }

export function PATCH(request: Request, context: IdContext) {
  return handlePATCH(request, context)
}
