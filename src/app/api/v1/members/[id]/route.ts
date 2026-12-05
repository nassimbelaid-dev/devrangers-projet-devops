import { protectedHandler } from "@backend/http/handler"

import {
  committeeIdSchema,
  updateMemberSchema,
} from "@backend/modules/committee/committee.dto"
import {
  deleteMember,
  getMember,
  updateMember,
} from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/members/{id} — Détail d'un membre. */
const handleGET = protectedHandler({}, async ({ actor, params }) => {
  const id = committeeIdSchema.parse(params.id)
  const member = await getMember(actor, id)
  return { data: member }
})

/** PATCH /api/v1/members/{id} — Modification des infos d'annuaire (ADMIN). */
const handlePATCH = protectedHandler(
  { body: updateMemberSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const id = committeeIdSchema.parse(params.id)
    const member = await updateMember(actor, id, body)
    return { data: member }
  }
)

/** DELETE /api/v1/members/{id} — Retrait d'un membre non référencé (ADMIN). */
const handleDELETE = protectedHandler(
  { capability: "accounts.administer" },
  async ({ actor, params }) => {
    const id = committeeIdSchema.parse(params.id)
    await deleteMember(actor, id)
    return { status: 204 }
  }
)

type IdContext = { params: Promise<{ id: string }> }

export function GET(request: Request, context: IdContext) {
  return handleGET(request, context)
}

export function PATCH(request: Request, context: IdContext) {
  return handlePATCH(request, context)
}

export function DELETE(request: Request, context: IdContext) {
  return handleDELETE(request, context)
}
