import { protectedHandler } from "@backend/http/handler"

import {
  committeeIdSchema,
  createMandateSchema,
} from "@backend/modules/committee/committee.dto"
import {
  createMandate,
  listMemberMandates,
} from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/members/{id}/mandates — Historique des mandats. */
const handleGET = protectedHandler({}, async ({ actor, params }) => {
  const memberId = committeeIdSchema.parse(params.id)
  const mandates = await listMemberMandates(actor, memberId)
  return { data: mandates }
})

/** POST /api/v1/members/{id}/mandates — Ajout / renouvellement de mandat (ADMIN). */
const handlePOST = protectedHandler(
  { body: createMandateSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const memberId = committeeIdSchema.parse(params.id)
    const mandate = await createMandate(actor, memberId, body)
    return { status: 201, data: mandate }
  }
)

type IdContext = { params: Promise<{ id: string }> }

export function GET(request: Request, context: IdContext) {
  return handleGET(request, context)
}

export function POST(request: Request, context: IdContext) {
  return handlePOST(request, context)
}
