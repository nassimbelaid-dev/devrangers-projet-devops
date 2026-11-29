import { Prisma } from "@/generated/prisma/client"

import type { PrismaClient } from "@/generated/prisma/client"

import { prisma } from "@/lib/prisma"

/** Client Prisma ordinaire (lectures) ou client transactionnel (écritures). */
export type DbClient = PrismaClient | Prisma.TransactionClient
/** Les primitives d'écriture exigent explicitement le client transactionnel. */
export type Tx = Prisma.TransactionClient

/** Singleton existant, à transmettre aux repositories pour les lectures ordinaires. */
export const readDb: PrismaClient = prisma

/**
 * Clé constante du verrou consultatif PostgreSQL commun à toutes les mutations du
 * comité (architecture §5). Toujours acquis en premier dans la transaction.
 */
// BigInt(...) et non un littéral `123n` : la cible TypeScript du projet est ES2017.
export const COMMITTEE_WRITE_LOCK_KEY = BigInt(2026112701)

const MAX_ATTEMPTS = 3
const TRANSIENT_CODES = new Set(["P2034", "40001", "40P01"])

function collectCodes(value: unknown, depth = 0, found = new Set<string>()) {
  if (depth > 4 || typeof value !== "object" || value === null) return found
  const record = value as Record<string, unknown>
  for (const key of ["code", "originalCode"]) {
    if (typeof record[key] === "string") found.add(record[key] as string)
  }
  for (const key of ["meta", "cause", "driverAdapterError"]) {
    collectCodes(record[key], depth + 1, found)
  }
  return found
}

export function isTransientDatabaseError(error: unknown) {
  return [...collectCodes(error)].some((code) => TRANSIENT_CODES.has(code))
}

/**
 * Ouvre UNE transaction courte, acquiert le verrou global, puis exécute `work`.
 * Réessaie (3 tentatives max) uniquement les conflits transitoires reconnus.
 * Aucun hachage, appel réseau ou envoi de fichier ne doit se faire dans `work`.
 */
export async function runInCommitteeTransaction<T>(
  work: (tx: Tx) => Promise<T>
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${COMMITTEE_WRITE_LOCK_KEY})`
          return work(tx)
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5_000,
          timeout: 10_000,
        }
      )
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || !isTransientDatabaseError(error))
        throw error
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt))
    }
  }
}
