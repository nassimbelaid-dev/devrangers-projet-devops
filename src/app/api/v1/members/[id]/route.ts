import { protectedHandler } from "@backend/http/handler"

import { updateMemberSchema } from "@backend/modules/committee/committee.dto"
import {
  deleteMember,
  getMember,
  updateMember,
} from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/members/{id} — Détail d'un membre. */
export const GET = protectedHandler({}, async ({ actor, params }) => {
  const id = String(params.id)
  const member = await getMember(actor, id)
  return { data: member }
})

/** PATCH /api/v1/members/{id} — Modification des infos d'annuaire (ADMIN). */
export const PATCH = protectedHandler(
  { body: updateMemberSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const id = String(params.id)
    const member = await updateMember(actor, id, body)
    return { data: member }
  }
)

/** DELETE /api/v1/members/{id} — Retrait d'un membre non référencé (ADMIN). */
export const DELETE = protectedHandler(
  { capability: "accounts.administer" },
  async ({ actor, params }) => {
    const id = String(params.id)
    await deleteMember(actor, id)
    return { status: 204 }
  }
)
