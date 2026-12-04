import { protectedHandler } from "@backend/http/handler"

import { updateSeatSchema } from "@backend/modules/committee/committee.dto"
import { updateSeat } from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** PATCH /api/v1/seats/{id} — Modification d'un siège (ADMIN). */
export const PATCH = protectedHandler(
  { body: updateSeatSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const id = String(params.id)
    const seat = await updateSeat(actor, id, body)
    return { data: seat }
  }
)
