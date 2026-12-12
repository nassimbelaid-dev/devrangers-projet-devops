import { protectedHandler } from "@backend/http/handler"

import {
  createMemberSchema,
  listMembersQuerySchema,
} from "@backend/modules/committee/committee.dto"
import {
  createMember,
  listMembers,
} from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/members — Liste paginée des membres. */
const handleGET = protectedHandler({}, async ({ actor, request }) => {
  const url = new URL(request.url)
  const raw = Object.fromEntries(url.searchParams.entries())
  const query = listMembersQuerySchema.parse(raw)

  const result = await listMembers(actor, query)
  return { data: result }
})

/** POST /api/v1/members — Création d'un membre + premier mandat (ADMIN). */
const handlePOST = protectedHandler(
  { body: createMemberSchema, capability: "accounts.administer" },
  async ({ actor, body }) => {
    const member = await createMember(actor, body)
    return { status: 201, data: member }
  }
)

export function GET(request: Request) {
  return handleGET(request)
}

export function POST(request: Request) {
  return handlePOST(request)
}
