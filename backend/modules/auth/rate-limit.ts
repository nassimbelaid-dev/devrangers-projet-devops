import { getEnv } from "../../config/env"

/**
 * Limiteur d'échecs de connexion EN MÉMOIRE (V1 mono-instance, architecture §4.1).
 * Non durable après redémarrage et non partagé entre instances : à remplacer par un
 * mécanisme partagé si l'exploitation devient multi-instance.
 */
type Entry = { count: number; resetAt: number }
const MAX_ENTRIES = 10_000
const byAccount = new Map<string, Entry>()
const byIp = new Map<string, Entry>()

function prune(store: Map<string, Entry>, now: number) {
  if (store.size < MAX_ENTRIES) return
  for (const [key, entry] of store) if (entry.resetAt <= now) store.delete(key)
  // Toujours trop plein : on retire les plus anciens (ordre d'insertion de la Map).
  for (const key of store.keys()) {
    if (store.size < MAX_ENTRIES) break
    store.delete(key)
  }
}

function blockedFor(
  store: Map<string, Entry>,
  key: string,
  max: number,
  now: number
) {
  const entry = store.get(key)
  if (!entry) return null
  if (entry.resetAt <= now) {
    store.delete(key)
    return null
  }
  return entry.count >= max ? (entry.resetAt - now) / 1000 : null
}

function bump(
  store: Map<string, Entry>,
  key: string,
  windowMs: number,
  now: number
) {
  const entry = store.get(key)
  if (!entry || entry.resetAt <= now) {
    prune(store, now)
    store.set(key, { count: 1, resetAt: now + windowMs })
  } else {
    entry.count++
  }
}

/** Secondes à attendre si la connexion est bloquée, sinon null. */
export function loginRetryAfter(
  keys: { account: string; ip: string | null },
  now = Date.now()
): number | null {
  const env = getEnv()
  const account = blockedFor(byAccount, keys.account, env.loginMaxAttempts, now)
  const ip = keys.ip
    ? blockedFor(byIp, keys.ip, env.loginIpMaxAttempts, now)
    : null
  if (account === null && ip === null) return null
  return Math.max(account ?? 0, ip ?? 0)
}

export function recordLoginFailure(
  keys: { account: string; ip: string | null },
  now = Date.now()
) {
  const windowMs = getEnv().loginWindowSeconds * 1000
  bump(byAccount, keys.account, windowMs, now)
  if (keys.ip) bump(byIp, keys.ip, windowMs, now)
}

export function clearLoginFailures(account: string) {
  byAccount.delete(account)
}

/** Réservé aux tests. */
export function resetLoginRateLimits() {
  byAccount.clear()
  byIp.clear()
}
