import { protectedHandler } from "@backend/http/handler"

import { patchProfileSchema } from "@backend/modules/profile/profile.dto"
import {
  getProfile,
  patchProfile,
} from "@backend/modules/profile/profile.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const handleGET = protectedHandler(
  { capability: "profile.self" },
  async ({ actor }) => ({ data: await getProfile(actor) })
)

const handlePATCH = protectedHandler(
  { capability: "profile.self", body: patchProfileSchema },
  async ({ actor, body }) => ({ data: await patchProfile(actor, body) })
)

export function GET(request: Request) {
  return handleGET(request)
}

export function PATCH(request: Request) {
  return handlePATCH(request)
}
