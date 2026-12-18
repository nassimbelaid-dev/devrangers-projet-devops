import { z } from "zod"

export const documentIdSchema = z.string().uuid().toLowerCase()
export const DOCUMENT_MAX_JSON_BYTES = 64 * 1024
export const documentNoteSchema = z
  .string()
  .max(5_000)
  .refine((value) => !value.includes("\0"))

const type = z.enum(["AGENDA", "MINUTES", "REPORT", "INVITATION", "OTHER"])
const status = z.enum(["DRAFT", "APPROVED", "ARCHIVED"])
const visibility = z.enum(["COMMITTEE", "PRESIDENCY", "ARCHIVES"])
const pageNumber = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().safe().min(1))

const fields = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .refine((value) => !value.includes("\0")),
  description: z
    .string()
    .max(10_000)
    .refine((value) => !value.includes("\0")),
  type,
  visibility,
  meetingId: documentIdSchema.nullable(),
})

export const createDocumentSchema = fields
  .partial({
    description: true,
    type: true,
    visibility: true,
    meetingId: true,
  })
  .strict()

export const updateDocumentSchema = fields
  .partial()
  .strict()
  .refine((input) => Object.keys(input).length > 0)

export const listDocumentsQuerySchema = z
  .object({
    type: type.optional(),
    status: status.optional(),
    excludeArchived: z
      .literal("true")
      .transform(() => true as const)
      .optional(),
    meetingId: documentIdSchema.optional(),
    q: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine((value) => !value.includes("\0"))
      .optional(),
    page: pageNumber.default("1"),
    pageSize: pageNumber.refine((size) => size <= 100).default("25"),
  })
  .strict()

export type CreateDocumentInput = z.output<typeof createDocumentSchema>
export type UpdateDocumentInput = z.output<typeof updateDocumentSchema>
export type ListDocumentsQuery = z.output<typeof listDocumentsQuerySchema>
