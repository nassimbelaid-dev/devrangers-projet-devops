import { protectedHandler } from "@backend/http/handler"

import { updateMandateSchema } from "@backend/modules/committee/committee.dto"
import { updateMandate } from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** PATCH /api/v1/mandates/{id} — Modification autorisée d'un mandat (ADMIN). */
export const PATCH = protectedHandler(
  { body: updateMandateSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const id = String(params.id)
    const mandate = await updateMandate(actor, id, body)
    return { data: mandate }
  }
)
