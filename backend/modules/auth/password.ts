import { randomBytes, scrypt, timingSafeEqual } from "node:crypto"

import { getEnv } from "../../config/env"
import { Errors } from "../../shared/errors"

/**
 * Format identique au seed : scrypt$ln=17,r=8,p=1$<sel base64url>$<empreinte base64url>
 * Sel 16 octets, empreinte 64 octets, N=2^17, r=8, p=1, maxmem 256 Mio.
 */
const PARAMS = {
  N: 131072,
  r: 8,
  p: 1,
  keyLength: 64,
  saltLength: 16,
  maxmem: 256 * 1024 * 1024,
} as const
const PREFIX = "scrypt$ln=17,r=8,p=1$"
// 16 octets → 22 caractères base64url ; 64 octets → 86 caractères (sans remplissage).
const STORED_FORMAT =
  /^scrypt\$ln=17,r=8,p=1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{86})$/
export const MAX_PASSWORD_BYTES = 1024

// Empreinte factice : même coût de calcul quand le compte n'existe pas.
const DUMMY = {
  salt: randomBytes(PARAMS.saltLength),
  hash: randomBytes(PARAMS.keyLength),
}

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      PARAMS.keyLength,
      { N: PARAMS.N, r: PARAMS.r, p: PARAMS.p, maxmem: PARAMS.maxmem },
      (error, key) => (error ? reject(error) : resolve(key))
    )
  })
}

// Limiteur de concurrence : chaque dérivation mobilise ≈128 Mio.
let active = 0
const waiters: Array<() => void> = []
const MAX_QUEUE = 32

async function withDerivationSlot<T>(task: () => Promise<T>): Promise<T> {
  if (active >= getEnv().scryptMaxConcurrency) {
    if (waiters.length >= MAX_QUEUE) throw Errors.serviceBusy()
    await new Promise<void>((resolve) => waiters.push(resolve)) // le créneau nous est transmis
  } else {
    active++
  }
  try {
    return await task()
  } finally {
    const next = waiters.shift()
    if (next) next()
    else active--
  }
}

function parseStoredHash(stored: string | null | undefined) {
  if (!stored) return null
  const match = STORED_FORMAT.exec(stored)
  if (!match) return null
  const salt = Buffer.from(match[1], "base64url")
  const hash = Buffer.from(match[2], "base64url")
  if (salt.length !== PARAMS.saltLength || hash.length !== PARAMS.keyLength)
    return null
  return { salt, hash }
}

/**
 * Vérifie un mot de passe contre un hash stocké, en temps constant.
 * Ne lève jamais pour un hash absent ou mal formé : renvoie false après un calcul
 * factice, pour ne pas révéler l'existence du compte par le temps de réponse.
 */
export async function verifyPassword(
  password: string,
  stored: string | null | undefined
): Promise<boolean> {
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return false
  const parsed = parseStoredHash(stored)
  const salt = parsed?.salt ?? DUMMY.salt
  const expected = parsed?.hash ?? DUMMY.hash
  const derived = await withDerivationSlot(() => derive(password, salt))
  const equal = timingSafeEqual(derived, expected)
  return parsed !== null && equal
}

/** Produit un hash compatible avec le seed (utile aux tests et au futur module accounts). */
export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    throw Errors.validation("Mot de passe trop long.")
  }
  const salt = randomBytes(PARAMS.saltLength)
  const hash = await withDerivationSlot(() => derive(password, salt))
  return `${PREFIX}${salt.toString("base64url")}$${hash.toString("base64url")}`
}
