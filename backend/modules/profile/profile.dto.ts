import { z } from "zod"

// PostgreSQL text requires valid Unicode and cannot store a NUL character.
const storableText = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => value.isWellFormed() && !value.includes("\0"))
    .nullable()

const profileFields = z
  .object({
    phone: storableText(30),
    position: storableText(100),
    department: storableText(150),
    bio: storableText(500),
  })
  .strict()

export const patchProfileSchema = profileFields
  .partial()
  .refine((body) => Object.values(body).some((value) => value !== undefined))

export type PatchProfileInput = z.infer<typeof patchProfileSchema>
export type ProfileDto = z.infer<typeof profileFields>
