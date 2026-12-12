import { AccountRole } from "@/generated/prisma/enums"
import { z } from "zod"

import { MAX_PASSWORD_BYTES } from "../auth/password"

export const accountIdSchema = z.string().uuid().toLowerCase()

const accountName = z
  .string()
  .trim()
  .min(1)
  .refine((value) => value.isWellFormed() && !value.includes("\0"))

const accountFields = z
  .object({
    firstName: accountName,
    lastName: accountName,
    email: z.string().trim().toLowerCase().email().max(254),
    role: z.nativeEnum(AccountRole),
    memberId: accountIdSchema.nullable(),
  })
  .strict()

export const accountIdentitySchema = accountFields.refine(
  ({ role, memberId }) => role === AccountRole.ADMIN || memberId !== null,
  { path: ["memberId"], message: "member_required" }
)

export const createAccountSchema = accountFields
  .extend({
    memberId: accountFields.shape.memberId.default(null),
    // Politique du seed : mesurer le minimum après trim, hacher la valeur originale.
    password: z
      .string()
      .refine(
        (value) =>
          value.trim().length >= 8 &&
          value.isWellFormed() &&
          Buffer.byteLength(value) <= MAX_PASSWORD_BYTES
      ),
  })
  .strict()
  .refine(
    ({ role, memberId }) => role === AccountRole.ADMIN || memberId !== null,
    {
      path: ["memberId"],
      message: "member_required",
    }
  )

export const updateAccountSchema = accountFields
  .partial()
  .refine((fields) =>
    Object.values(fields).some((value) => value !== undefined)
  )

export const accountStatusSchema = z.object({ isActive: z.boolean() }).strict()

const positiveInteger = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(Number.MAX_SAFE_INTEGER))

export const accountsQuerySchema = z
  .object({
    page: positiveInteger.default("1"),
    pageSize: positiveInteger.pipe(z.number().max(100)).default("25"),
  })
  .strict()

export type AccountIdentity = z.output<typeof accountIdentitySchema>
export type CreateAccountInput = z.output<typeof createAccountSchema>
export type UpdateAccountInput = z.output<typeof updateAccountSchema>
export type AccountsQuery = z.output<typeof accountsQuerySchema>

export type AccountDto = {
  id: string
  firstName: string
  lastName: string
  email: string
  role: AccountRole
  isActive: boolean
  member: { id: string; fullName: string } | null
}
