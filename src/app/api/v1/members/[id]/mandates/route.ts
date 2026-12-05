import { protectedHandler } from "@backend/http/handler"

import { createMandateSchema } from "@backend/modules/committee/committee.dto"
import {
  createMandate,
  listMemberMandates,
} from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/members/{id}/mandates — Historique des mandats. */
export const GET = protectedHandler({}, async ({ actor, params }) => {
  const memberId = String(params.id)
  const mandates = await listMemberMandates(actor, memberId)
  return { data: mandates }
})

/** POST /api/v1/members/{id}/mandates — Ajout / renouvellement de mandat (ADMIN). */
export const POST = protectedHandler(
  { body: createMandateSchema, capability: "accounts.administer" },
  async ({ actor, params, body }) => {
    const memberId = String(params.id)
    const mandate = await createMandate(actor, memberId, body)
    return { status: 201, data: mandate }
  }
)
