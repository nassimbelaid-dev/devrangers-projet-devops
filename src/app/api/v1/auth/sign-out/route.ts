import { publicHandler } from "@backend/http/handler"
import {
  buildClearedSessionCookie,
  readSessionToken,
} from "@backend/modules/auth/session"

import { signOut } from "@backend/modules/auth/auth.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST /api/v1/auth/sign-out : révoque la session côté serveur et efface le cookie. */
const handleSignOut = publicHandler({}, async ({ request }) => {
  await signOut(readSessionToken(request))
  return { status: 204, setCookies: [buildClearedSessionCookie()] }
})

export function POST(request: Request) {
  return handleSignOut(request)
}
