import type { DbClient, Tx } from "../../db/transaction"

/**
 * Accès aux données de l'authentification : comptes (lecture) et sessions.
 * Aucune décision métier ici : les services fournissent les prédicats et l'heure.
 */

const actorAccountSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  isActive: true,
  member: { select: { id: true, fullName: true } },
} as const

/** Compte pour la connexion (projection interne, contient le hash). */
export function findAccountForSignIn(db: DbClient, email: string) {
  return db.account.findUnique({
    where: { email },
    select: { ...actorAccountSelect, passwordHash: true },
  })
}

/** Relecture sous verrou (dans la transaction) avant création de la session. */
export function findAccountForSessionCreation(tx: Tx, accountId: string) {
  return tx.account.findUnique({
    where: { id: accountId },
    select: { ...actorAccountSelect, passwordHash: true },
  })
}

export function insertSession(
  tx: Tx,
  data: { accountId: string; tokenHash: string; expiresAt: Date }
) {
  return tx.accountSession.create({ data, select: { id: true } })
}

const sessionSelect = {
  id: true,
  expiresAt: true,
  account: { select: actorAccountSelect },
} as const

/** Session valide (non expirée) d'un compte actif, à partir de l'empreinte du jeton. */
export function findActiveSessionByTokenHash(
  db: DbClient,
  tokenHash: string,
  now: Date
) {
  return db.accountSession.findFirst({
    where: { tokenHash, expiresAt: { gt: now }, account: { isActive: true } },
    select: sessionSelect,
  })
}

export function findActiveSessionById(
  db: DbClient,
  sessionId: string,
  now: Date
) {
  return db.accountSession.findFirst({
    where: {
      id: sessionId,
      expiresAt: { gt: now },
      account: { isActive: true },
    },
    select: sessionSelect,
  })
}

/** Déconnexion : suppression réelle de la session. */
export async function deleteSessionByTokenHash(tx: Tx, tokenHash: string) {
  const { count } = await tx.accountSession.deleteMany({ where: { tokenHash } })
  return count
}

/** Révocation globale d'un compte. */
export async function deleteSessionsByAccountId(tx: Tx, accountId: string) {
  const { count } = await tx.accountSession.deleteMany({ where: { accountId } })
  return count
}

export async function findExpiredSessionIds(
  db: DbClient,
  now: Date,
  limit: number
) {
  const rows = await db.accountSession.findMany({
    where: { expiresAt: { lte: now } },
    select: { id: true },
    orderBy: { expiresAt: "asc" },
    take: limit,
  })
  return rows.map((row) => row.id)
}

export async function deleteSessionsByIds(tx: Tx, ids: string[]) {
  if (ids.length === 0) return 0
  const { count } = await tx.accountSession.deleteMany({
    where: { id: { in: ids } },
  })
  return count
}
