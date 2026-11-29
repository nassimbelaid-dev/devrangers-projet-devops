import { z } from "zod"

import type { AccountRole } from "@/generated/prisma/client"
import type { Capability } from "./permissions"

import { capabilitiesOf } from "./permissions"

/* ------------------------------- Entrées ------------------------------------ */

/** Connexion : e-mail normalisé, mot de passe jamais tronqué ni transformé. */
export const signInSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(1)
      .refine((value) => Buffer.byteLength(value) <= 1024, "too_long"),
  })
  .strict()

export type SignInInput = z.output<typeof signInSchema>

/* -------------------------------- Acteur ------------------------------------ */

/** Identité réelle, relue en base à chaque requête (jamais fournie par le client). */
export type Actor = Readonly<{
  sessionId: string
  accountId: string
  email: string
  firstName: string
  lastName: string
  role: AccountRole
  member: Readonly<{ id: string; fullName: string }> | null
}>

/* -------------------------------- Sorties ----------------------------------- */

/** Données publiques de l'utilisateur connecté : ni mot de passe, ni hash, ni jeton. */
export type SessionUserDto = {
  id: string
  email: string
  firstName: string
  lastName: string
  role: AccountRole
  member: { id: string; fullName: string } | null
  capabilities: Capability[]
}

export function toSessionUserDto(actor: Actor): SessionUserDto {
  return {
    id: actor.accountId,
    email: actor.email,
    firstName: actor.firstName,
    lastName: actor.lastName,
    role: actor.role,
    member: actor.member
      ? { id: actor.member.id, fullName: actor.member.fullName }
      : null,
    capabilities: [...capabilitiesOf(actor.role)],
  }
}

export type SignInResultDto = { user: SessionUserDto; expiresAt: string }
