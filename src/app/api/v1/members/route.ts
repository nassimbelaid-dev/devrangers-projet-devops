import { protectedHandler } from "@backend/http/handler"
import {
  createMemberSchema,
  listMembersQuerySchema,
} from "@backend/modules/committee/committee.dto"
import {
  createMember,
  listMembers,
} from "@backend/modules/committee/committee.service"
import { Errors } from "@backend/shared/errors"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/members — Liste paginée des membres. */
export const GET = protectedHandler({}, async ({ actor, request }) => {
  const url = new URL(request.url)
  const raw = Object.fromEntries(url.searchParams.entries())
  const parsed = listMembersQuerySchema.safeParse(raw)
  if (!parsed.success) {
    throw Errors.validation("Paramètres de recherche invalides.")
  }

  return await listMembers(actor, parsed.data)
})

/** POST /api/v1/members — Création d'un membre + premier mandat (ADMIN). */
export const POST = protectedHandler(
  { body: createMemberSchema, capability: "accounts.administer" },
  async ({ actor, body }) => {
    const member = await createMember(actor, body)
    return { status: 201, data: member }
  }
)
