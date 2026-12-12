import type { Tx } from "../../db/transaction"
import type { Actor, SessionUserDto, SignInInput } from "./auth.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { toSessionUserDto } from "./auth.dto"
import * as repository from "./auth.repository"
import { verifyPassword } from "./password"
import { requireCapability } from "./permissions"
import {
  clearLoginFailures,
  loginRetryAfter,
  recordLoginFailure,
} from "./rate-limit"
import {
  computeSessionExpiry,
  generateSessionToken,
  hashSessionToken,
  isWellFormedToken,
  readSessionToken,
} from "./session"

export { requireCapability }

type ActorRow = {
  id: string
  email: string
  firstName: string
  lastName: string
  role: Actor["role"]
  member: { id: string; fullName: string } | null
}

function toActor(sessionId: string, account: ActorRow): Actor {
  return Object.freeze({
    sessionId,
    accountId: account.id,
    email: account.email,
    firstName: account.firstName,
    lastName: account.lastName,
    role: account.role,
    member: account.member ? { ...account.member } : null,
  })
}

/* -------------------------------- Connexion --------------------------------- */

export type SignInResult = {
  user: SessionUserDto
  expiresAt: Date
  token: string
}

/**
 * Connexion. Le jeton brut n'est retourné qu'au handler, pour le cookie : il ne doit
 * jamais figurer dans un corps JSON ni dans un journal.
 */
export async function signIn(
  input: SignInInput,
  context: { ip: string | null }
): Promise<SignInResult> {
  const keys = { account: input.email, ip: context.ip }

  const retryAfter = loginRetryAfter(keys)
  if (retryAfter !== null) throw Errors.tooManyAttempts(retryAfter)

  // Lecture et dérivation scrypt HORS transaction : jamais de hachage sous verrou.
  const account = await repository.findAccountForSignIn(readDb, input.email)
  const passwordOk = await verifyPassword(input.password, account?.passwordHash)

  if (!account || !passwordOk || !account.isActive) {
    recordLoginFailure(keys)
    throw Errors.invalidCredentials() // message identique dans tous les cas
  }

  const { token, tokenHash } = generateSessionToken()
  const expiresAt = computeSessionExpiry()

  // Sous verrou : revérifier compte, état et identifiants avant de créer la session.
  const created = await runInCommitteeTransaction(async (tx) => {
    const fresh = await repository.findAccountForSessionCreation(tx, account.id)
    if (
      !fresh ||
      !fresh.isActive ||
      fresh.email !== input.email ||
      fresh.passwordHash !== account.passwordHash
    ) {
      return null
    }
    const session = await repository.insertSession(tx, {
      accountId: fresh.id,
      tokenHash,
      expiresAt,
    })
    return toActor(session.id, fresh)
  })

  if (!created) throw Errors.invalidCredentials()

  clearLoginFailures(input.email)
  return { user: toSessionUserDto(created), expiresAt, token }
}

/* ------------------------------- Déconnexion -------------------------------- */

/** Idempotente : supprime la session si elle existe, sans rien révéler. */
export async function signOut(token: string | null): Promise<void> {
  if (!isWellFormedToken(token)) return
  const tokenHash = hashSessionToken(token)
  await runInCommitteeTransaction((tx) =>
    repository.deleteSessionByTokenHash(tx, tokenHash)
  )
}

/* ----------------------------- Acteur authentifié --------------------------- */

/**
 * À utiliser dans les handlers protégés : charge la session valide et le compte actif
 * depuis PostgreSQL à CHAQUE requête. Toute cause d'échec donne le même 401.
 */
export async function requireActor(request: Request): Promise<Actor> {
  const token = readSessionToken(request)
  if (!isWellFormedToken(token)) throw Errors.unauthenticated()

  const session = await repository.findActiveSessionByTokenHash(
    readDb,
    hashSessionToken(token),
    new Date()
  )
  if (!session) throw Errors.unauthenticated()
  return toActor(session.id, session.account)
}

/**
 * À appeler au début d'une transaction d'écriture protégée : revérifie que la session
 * est toujours valide, le compte actif et le rôle inchangé, puis retourne l'acteur à jour.
 */
export async function revalidateActor(tx: Tx, actor: Actor): Promise<Actor> {
  const session = await repository.findActiveSessionById(
    tx,
    actor.sessionId,
    new Date()
  )
  if (
    !session ||
    session.account.id !== actor.accountId ||
    session.account.role !== actor.role
  ) {
    throw Errors.unauthenticated()
  }
  return toActor(session.id, session.account)
}

export function getCurrentUser(actor: Actor): SessionUserDto {
  return toSessionUserDto(actor)
}

/* --------------------------- Révocation et purge ---------------------------- */

/**
 * Révoque toutes les sessions d'un compte (suppression des lignes).
 * À appeler DANS la transaction qui modifie le compte (mot de passe, rôle, lien membre,
 * désactivation) : `runInCommitteeTransaction((tx) => { ...; return revokeSessions(tx, id) })`.
 */
export function revokeSessions(tx: Tx, accountId: string): Promise<number> {
  return repository.deleteSessionsByAccountId(tx, accountId)
}

/** Purge par lots des sessions expirées ; retourne le nombre de sessions supprimées. */
export async function purgeExpiredSessions(now = new Date(), batchSize = 500) {
  let total = 0
  for (;;) {
    const ids = await repository.findExpiredSessionIds(readDb, now, batchSize)
    if (ids.length === 0) return total
    total += await runInCommitteeTransaction((tx) =>
      repository.deleteSessionsByIds(tx, ids)
    )
    if (ids.length < batchSize) return total
  }
}
