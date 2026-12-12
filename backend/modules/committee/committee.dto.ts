import { z } from "zod"

import type {
  AccountRole,
  MandateFunction,
  MandateKind,
} from "@/generated/prisma/client"

/* -------------------------------- Constantes -------------------------------- */

export const MANDATE_FUNCTIONS = [
  "PRESIDENT",
  "SECRETARY",
  "MEMBER",
  "ARCHIVIST",
  "ADMIN",
] as const satisfies readonly MandateFunction[]

export const MANDATE_KINDS = [
  "TITULAR",
  "SUBSTITUTE",
] as const satisfies readonly MandateKind[]

/** Date civile YYYY-MM-DD (jour inclusif, indépendant du fuseau navigateur). */
const civilDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date_invalide")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number)
    const date = new Date(Date.UTC(y, m - 1, d))
    return (
      date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d
    )
  }, "date_invalide")

export const committeeIdSchema = z.string().uuid()

/* -------------------------------- Entrées ----------------------------------- */

/** Création d'un membre + premier mandat (opération atomique). */
export const createMemberSchema = z
  .object({
    fullName: z.string().trim().min(1).max(200),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: z.string().trim().max(40).optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
    mandate: z
      .object({
        seatId: z.string().uuid(),
        function: z.enum(MANDATE_FUNCTIONS),
        kind: z.enum(MANDATE_KINDS),
        startDate: civilDate,
        endDate: civilDate,
      })
      .strict()
      .refine((m) => m.startDate <= m.endDate, {
        message: "end_before_start",
        path: ["endDate"],
      }),
  })
  .strict()

export type CreateMemberInput = z.output<typeof createMemberSchema>

/** Modification des informations d'annuaire d'un membre (sans mandat). */
export const updateMemberSchema = z
  .object({
    fullName: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    phone: z.string().trim().max(40).optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "empty_patch",
  })

export type UpdateMemberInput = z.output<typeof updateMemberSchema>

/** Ajout / renouvellement d'un mandat. */
export const createMandateSchema = z
  .object({
    seatId: z.string().uuid(),
    function: z.enum(MANDATE_FUNCTIONS),
    kind: z.enum(MANDATE_KINDS),
    startDate: civilDate,
    endDate: civilDate,
  })
  .strict()
  .refine((m) => m.startDate <= m.endDate, {
    message: "end_before_start",
    path: ["endDate"],
  })

export type CreateMandateInput = z.output<typeof createMandateSchema>

/** Modification autorisée d'un mandat (dates / fonction / kind / siège). */
export const updateMandateSchema = z
  .object({
    seatId: z.string().uuid().optional(),
    function: z.enum(MANDATE_FUNCTIONS).optional(),
    kind: z.enum(MANDATE_KINDS).optional(),
    startDate: civilDate.optional(),
    endDate: civilDate.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "empty_patch",
  })

export type UpdateMandateInput = z.output<typeof updateMandateSchema>

/** Création d'un siège. */
export const createSeatSchema = z
  .object({
    label: z.string().trim().min(1).max(100),
  })
  .strict()

export type CreateSeatInput = z.output<typeof createSeatSchema>

/** Modification d'un siège. */
export const updateSeatSchema = z
  .object({
    label: z.string().trim().min(1).max(100),
  })
  .strict()

export type UpdateSeatInput = z.output<typeof updateSeatSchema>

/** Filtres de liste des membres. */
export const listMembersQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    function: z.enum(MANDATE_FUNCTIONS).optional(),
    kind: z.enum(MANDATE_KINDS).optional(),
    seatId: z.string().uuid().optional(),
    status: z.enum(["upcoming", "active", "ended"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()

export type ListMembersQuery = z.output<typeof listMembersQuerySchema>

/** Occupation des sièges à une date. */
export const seatsAsOfQuerySchema = z
  .object({
    asOf: civilDate.optional(),
  })
  .strict()

export type SeatsAsOfQuery = z.output<typeof seatsAsOfQuerySchema>

/* -------------------------------- Sorties ----------------------------------- */

export type MandateDto = {
  id: string
  memberId: string
  seatId: string
  seatLabel: string
  function: MandateFunction
  kind: MandateKind
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  status: "upcoming" | "active" | "ended"
}

export type MemberDto = {
  id: string
  fullName: string
  email: string
  phone: string | null
  notes: string | null
  currentMandate: MandateDto | null
  matchingMandate?: MandateDto
  mandatesCount: number
}

export type MemberDetailDto = MemberDto & {
  mandates: MandateDto[]
  account: {
    id: string
    email: string
    role: AccountRole
    isActive: boolean
  } | null
}

export type SeatDto = {
  id: string
  label: string
  titular: {
    memberId: string
    memberName: string
    mandateId: string
    function: MandateFunction
    startDate: string
    endDate: string
  } | null
  substitute: {
    memberId: string
    memberName: string
    mandateId: string
    function: MandateFunction
    startDate: string
    endDate: string
  } | null
}

export type Paginated<T> = {
  data: T[]
  page: { number: number; size: number; total: number }
}
