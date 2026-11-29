import { publicHandler } from "@backend/http/handler"
import { signInSchema } from "@backend/modules/auth/auth.dto"
import { signIn } from "@backend/modules/auth/auth.service"
import { buildSessionCookie } from "@backend/modules/auth/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST /api/v1/auth/sign-in : transport HTTP uniquement, la logique est dans le service. */
export const POST = publicHandler({ body: signInSchema }, async ({ body, ip }) => {
  const { user, expiresAt, token } = await signIn(body, { ip })
  return {
    status: 200,
    data: { user, expiresAt: expiresAt.toISOString() },
    setCookies: [buildSessionCookie(token, expiresAt)],
  }
})
