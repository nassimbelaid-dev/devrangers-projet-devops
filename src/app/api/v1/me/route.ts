import { protectedHandler } from "@backend/http/handler"

import { getCurrentUser } from "@backend/modules/auth/auth.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/me : identité, rôle, lien membre et capacités de l'utilisateur connecté. */
export const GET = protectedHandler({}, async ({ actor }) => ({
  data: getCurrentUser(actor),
}))
