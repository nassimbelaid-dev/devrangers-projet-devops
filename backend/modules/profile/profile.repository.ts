import type { DbClient, Tx } from "@backend/db/transaction"
import type { PatchProfileInput, ProfileDto } from "./profile.dto"

const profileSelect = {
  phone: true,
  position: true,
  department: true,
  bio: true,
} as const

export function findProfile(
  db: DbClient,
  accountId: string
): Promise<ProfileDto | null> {
  return db.accountProfile.findUnique({
    where: { accountId },
    select: profileSelect,
  })
}

export function upsertProfile(
  tx: Tx,
  accountId: string,
  changes: PatchProfileInput
): Promise<ProfileDto> {
  return tx.accountProfile.upsert({
    where: { accountId },
    create: { accountId, ...changes },
    update: changes,
    select: profileSelect,
  })
}
