import { readDb, runInCommitteeTransaction } from "@backend/db/transaction"
import { requireCapability } from "@backend/modules/auth/permissions"

import type { Actor } from "@backend/modules/auth/auth.dto"
import type { PatchProfileInput, ProfileDto } from "./profile.dto"

import { findProfile, upsertProfile } from "./profile.repository"
import { revalidateActor } from "@backend/modules/auth/auth.service"

export async function getProfile(actor: Actor): Promise<ProfileDto> {
  requireCapability(actor, "profile.self")
  return (
    (await findProfile(readDb, actor.accountId)) ?? {
      phone: null,
      position: null,
      department: null,
      bio: null,
    }
  )
}

export function patchProfile(
  actor: Actor,
  body: PatchProfileInput
): Promise<ProfileDto> {
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    requireCapability(current, "profile.self")

    const { phone, position, department, bio } = body
    const changes: PatchProfileInput = {}
    if (phone !== undefined) changes.phone = phone
    if (position !== undefined) changes.position = position
    if (department !== undefined) changes.department = department
    if (bio !== undefined) changes.bio = bio

    return upsertProfile(tx, current.accountId, changes)
  })
}
