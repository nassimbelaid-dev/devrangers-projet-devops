import { createHash, randomBytes } from "node:crypto"

import { getEnv } from "../../config/env"

/**
 * Primitives de session : aucune requête Prisma ici (la persistance est dans
 * auth.repository.ts). Jeton opaque de 32 octets ; seul son SHA-256 est stocké.
 */
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/ // 32 octets en base64url

export function generateSessionToken() {
  const token = randomBytes(32).toString("base64url")
  return { token, tokenHash: hashSessionToken(token) }
}

/** SHA-256 hexadécimal minuscule de la valeur exacte transmise dans le cookie. */
export function hashSessionToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex")
}

export function isWellFormedToken(
  token: string | null | undefined
): token is string {
  return typeof token === "string" && TOKEN_FORMAT.test(token)
}

export function computeSessionExpiry(now = new Date()) {
  return new Date(now.getTime() + getEnv().sessionTtlSeconds * 1000)
}

/** Préfixe __Host- uniquement en HTTPS (il exige Secure, Path=/ et aucun Domain). */
export function sessionCookieName() {
  return getEnv().secureCookies ? "__Host-comite_session" : "comite_session"
}

function attributes(env = getEnv()) {
  return `Path=/; HttpOnly; SameSite=Lax${env.secureCookies ? "; Secure" : ""}`
}

export function buildSessionCookie(
  token: string,
  expiresAt: Date,
  now = new Date()
) {
  const maxAge = Math.max(
    0,
    Math.floor((expiresAt.getTime() - now.getTime()) / 1000)
  )
  return `${sessionCookieName()}=${token}; ${attributes()}; Max-Age=${maxAge}; Expires=${expiresAt.toUTCString()}`
}

export function buildClearedSessionCookie() {
  return `${sessionCookieName()}=; ${attributes()}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
}

/** Lit le jeton brut dans l'en-tête Cookie (null si absent). */
export function readSessionToken(request: Request): string | null {
  const header = request.headers.get("cookie")
  if (!header) return null
  const name = sessionCookieName()
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return rest.join("=") || null
  }
  return null
}
