import { z } from "zod"

/**
 * Configuration serveur.
 * Aucune valeur de variable n'est jamais écrite dans un message d'erreur.
 */
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  /** Origine publique exacte de l'application (schéma + hôte + port), sans chemin. */
  APP_ORIGIN: z.string().url().default("http://localhost:3000"),
  /** Durée absolue d'une session (12 h par défaut, sans renouvellement glissant en V1). */
  SESSION_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(300)
    .max(7 * 24 * 3600)
    .default(12 * 3600),
  /** Échecs de connexion tolérés par compte et par fenêtre. */
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(100).default(5),
  /** Échecs de connexion tolérés par adresse IP (uniquement si TRUST_PROXY=true). */
  LOGIN_IP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(1000).default(30),
  LOGIN_WINDOW_SECONDS: z.coerce.number().int().min(1).max(86400).default(900),
  /** Nombre maximal de dérivations scrypt simultanées (≈128 Mio chacune). */
  SCRYPT_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  /** true uniquement derrière un reverse proxy de confiance qui renseigne X-Forwarded-For. */
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  FILE_STORAGE_DIR: z.string().min(1).default(".private-files"),
})

export type Env = Readonly<{
  nodeEnv: "development" | "test" | "production"
  appOrigin: string
  secureCookies: boolean
  sessionTtlSeconds: number
  loginMaxAttempts: number
  loginIpMaxAttempts: number
  loginWindowSeconds: number
  scryptMaxConcurrency: number
  trustProxy: boolean
  fileStorageDir: string
}>

let cached: Env | undefined

export function getEnv(): Env {
  if (cached) return cached

  const raw: Record<string, string | undefined> = {}
  for (const key of Object.keys(schema.shape)) {
    const value = process.env[key]
    raw[key] =
      value === undefined || value.trim() === "" ? undefined : value.trim()
  }

  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const names = [
      ...new Set(parsed.error.issues.map((issue) => issue.path.join("."))),
    ]
    throw new Error(`Configuration invalide : ${names.join(", ")}.`)
  }

  const origin = new URL(parsed.data.APP_ORIGIN).origin
  cached = Object.freeze({
    nodeEnv: parsed.data.NODE_ENV,
    appOrigin: origin,
    secureCookies: origin.startsWith("https://"),
    sessionTtlSeconds: parsed.data.SESSION_TTL_SECONDS,
    loginMaxAttempts: parsed.data.LOGIN_MAX_ATTEMPTS,
    loginIpMaxAttempts: parsed.data.LOGIN_IP_MAX_ATTEMPTS,
    loginWindowSeconds: parsed.data.LOGIN_WINDOW_SECONDS,
    scryptMaxConcurrency: parsed.data.SCRYPT_MAX_CONCURRENCY,
    trustProxy: parsed.data.TRUST_PROXY === "true",
    fileStorageDir: parsed.data.FILE_STORAGE_DIR,
  })
  return cached
}

/** Réservé aux tests : relit process.env au prochain appel de getEnv(). */
export function resetEnvCache() {
  cached = undefined
}
