import type {
  MandateFunction,
  MandateKind,
  Prisma,
} from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"

/* -------------------------------- Helpers ----------------------------------- */

function toCivilDate(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function mandateStatus(
  startDate: Date,
  endDate: Date,
  asOf: Date
): "upcoming" | "active" | "ended" {
  const day = toCivilDate(asOf)
  const start = toCivilDate(startDate)
  const end = toCivilDate(endDate)
  if (start > day) return "upcoming"
  if (end < day) return "ended"
  return "active"
}

const mandateSelect = {
  id: true,
  memberId: true,
  seatId: true,
  function: true,
  kind: true,
  startDate: true,
  endDate: true,
  seat: { select: { label: true } },
} as const

type MandateRow = {
  id: string
  memberId: string
  seatId: string
  function: MandateFunction
  kind: MandateKind
  startDate: Date
  endDate: Date
  seat: { label: string }
}

export function toMandateDto(row: MandateRow, asOf = new Date()) {
  return {
    id: row.id,
    memberId: row.memberId,
    seatId: row.seatId,
    seatLabel: row.seat.label,
    function: row.function,
    kind: row.kind,
    startDate: toCivilDate(row.startDate),
    endDate: toCivilDate(row.endDate),
    status: mandateStatus(row.startDate, row.endDate, asOf),
  }
}

/* -------------------------------- Members ----------------------------------- */

export async function findMembers(
  db: DbClient,
  params: {
    q?: string
    function?: MandateFunction
    kind?: MandateKind
    seatId?: string
    status?: "upcoming" | "active" | "ended"
    page: number
    pageSize: number
    asOf?: Date
  }
) {
  const asOf = params.asOf ?? new Date()
  const day = toCivilDate(asOf)

  const where: Prisma.MemberWhereInput = {}

  if (params.q) {
    where.OR = [
      { fullName: { contains: params.q, mode: "insensitive" } },
      { email: { contains: params.q, mode: "insensitive" } },
    ]
  }

  const hasMandateFilters = Boolean(
    params.function || params.kind || params.seatId || params.status
  )
  if (hasMandateFilters) {
    const mandateFilter: Prisma.MandateWhereInput = {}
    if (params.function) mandateFilter.function = params.function
    if (params.kind) mandateFilter.kind = params.kind
    if (params.seatId) mandateFilter.seatId = params.seatId

    if (params.status === "active") {
      mandateFilter.startDate = { lte: new Date(day) }
      mandateFilter.endDate = { gte: new Date(day) }
    } else if (params.status === "upcoming") {
      mandateFilter.startDate = { gt: new Date(day) }
    } else if (params.status === "ended") {
      mandateFilter.endDate = { lt: new Date(day) }
    }

    where.mandates = { some: mandateFilter }
  }

  const [total, rows] = await Promise.all([
    db.member.count({ where }),
    db.member.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        notes: true,
        mandates: {
          select: mandateSelect,
          orderBy: { startDate: "desc" },
        },
      },
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
  ])

  return {
    total,
    rows: rows.map((member) => {
      const mandates = member.mandates.map((m) => toMandateDto(m, asOf))
      const current =
        mandates.find((m) => m.status === "active") ??
        mandates.find((m) => m.status === "upcoming") ??
        null
      const matchingMandate = hasMandateFilters
        ? mandates.find(
            (m) =>
              (!params.function || m.function === params.function) &&
              (!params.kind || m.kind === params.kind) &&
              (!params.seatId || m.seatId === params.seatId) &&
              (!params.status || m.status === params.status)
          )
        : undefined
      return {
        id: member.id,
        fullName: member.fullName,
        email: member.email,
        phone: member.phone,
        notes: member.notes,
        currentMandate: current,
        matchingMandate,
        mandatesCount: mandates.length,
      }
    }),
  }
}

export async function findMemberById(
  db: DbClient,
  id: string,
  asOf = new Date()
) {
  const member = await db.member.findUnique({
    where: { id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      notes: true,
      account: {
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
        },
      },
      mandates: {
        select: mandateSelect,
        orderBy: { startDate: "desc" },
      },
    },
  })

  if (!member) return null

  const mandates = member.mandates.map((m) => toMandateDto(m, asOf))
  const current =
    mandates.find((m) => m.status === "active") ??
    mandates.find((m) => m.status === "upcoming") ??
    null

  return {
    id: member.id,
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    notes: member.notes,
    currentMandate: current,
    mandatesCount: mandates.length,
    mandates,
    account: member.account,
  }
}

export function findMemberByEmail(db: DbClient, email: string) {
  return db.member.findUnique({
    where: { email },
    select: { id: true },
  })
}

export function insertMember(
  tx: Tx,
  data: {
    fullName: string
    email: string
    phone?: string | null
    notes?: string | null
  }
) {
  return tx.member.create({
    data: {
      fullName: data.fullName,
      email: data.email,
      phone: data.phone ?? null,
      notes: data.notes ?? null,
    },
    select: { id: true },
  })
}

export function updateMember(
  tx: Tx,
  id: string,
  data: {
    fullName?: string
    email?: string
    phone?: string | null
    notes?: string | null
  }
) {
  return tx.member.update({
    where: { id },
    data: {
      ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
    select: { id: true },
  })
}

/** Vérifie si le membre est référencé (participations, actions, propositions…). */
export async function isMemberReferenced(db: DbClient, memberId: string) {
  const [participations, actions, proposals] = await Promise.all([
    db.meetingParticipant.count({ where: { memberId }, take: 1 }),
    db.committeeAction.count({
      where: { assigneeMemberId: memberId },
      take: 1,
    }),
    db.agendaProposal.count({
      where: {
        OR: [{ authorMemberId: memberId }, { reviewerMemberId: memberId }],
      },
      take: 1,
    }),
  ])
  return participations > 0 || actions > 0 || proposals > 0
}

/* -------------------------------- Mandates ---------------------------------- */

export function insertMandate(
  tx: Tx,
  data: {
    memberId: string
    seatId: string
    function: MandateFunction
    kind: MandateKind
    startDate: string // YYYY-MM-DD
    endDate: string
  }
) {
  return tx.mandate.create({
    data: {
      memberId: data.memberId,
      seatId: data.seatId,
      function: data.function,
      kind: data.kind,
      startDate: new Date(data.startDate),
      endDate: new Date(data.endDate),
    },
    select: mandateSelect,
  })
}

export function findMandateById(db: DbClient, id: string) {
  return db.mandate.findUnique({
    where: { id },
    select: {
      ...mandateSelect,
      meetingParticipations: {
        where: { meeting: { status: { notIn: ["PLANNED", "CANCELLED"] } } },
        select: { id: true },
        take: 1,
      },
      ballotVotes: { select: { id: true }, take: 1 },
    },
  })
}

export function updateMandate(
  tx: Tx,
  id: string,
  data: {
    seatId?: string
    function?: MandateFunction
    kind?: MandateKind
    startDate?: string
    endDate?: string
  }
) {
  return tx.mandate.update({
    where: { id },
    data: {
      ...(data.seatId !== undefined ? { seatId: data.seatId } : {}),
      ...(data.function !== undefined ? { function: data.function } : {}),
      ...(data.kind !== undefined ? { kind: data.kind } : {}),
      ...(data.startDate !== undefined
        ? { startDate: new Date(data.startDate) }
        : {}),
      ...(data.endDate !== undefined
        ? { endDate: new Date(data.endDate) }
        : {}),
    },
    select: mandateSelect,
  })
}

export function findMandatesByMember(db: DbClient, memberId: string) {
  return db.mandate.findMany({
    where: { memberId },
    select: mandateSelect,
    orderBy: { startDate: "desc" },
  })
}

/** Compte les mandats d'un membre (pour interdire la suppression du dernier). */
export function countMandatesByMember(db: DbClient, memberId: string) {
  return db.member
    .count({
      where: { id: memberId },
    })
    .then(() => db.mandate.count({ where: { memberId } }))
}

/* -------------------------------- Seats ------------------------------------- */

export async function findSeats(db: DbClient, asOf?: Date) {
  const day = asOf ? toCivilDate(asOf) : toCivilDate(new Date())
  const date = new Date(day)

  const seats = await db.seat.findMany({
    select: {
      id: true,
      label: true,
      mandates: {
        where: {
          startDate: { lte: date },
          endDate: { gte: date },
        },
        select: {
          id: true,
          function: true,
          kind: true,
          startDate: true,
          endDate: true,
          member: { select: { id: true, fullName: true } },
        },
      },
    },
    orderBy: { label: "asc" },
  })

  return seats.map((seat) => {
    const titular = seat.mandates.find((m) => m.kind === "TITULAR") ?? null
    const substitute =
      seat.mandates.find((m) => m.kind === "SUBSTITUTE") ?? null

    return {
      id: seat.id,
      label: seat.label,
      titular: titular
        ? {
            memberId: titular.member.id,
            memberName: titular.member.fullName,
            mandateId: titular.id,
            function: titular.function,
            startDate: toCivilDate(titular.startDate),
            endDate: toCivilDate(titular.endDate),
          }
        : null,
      substitute: substitute
        ? {
            memberId: substitute.member.id,
            memberName: substitute.member.fullName,
            mandateId: substitute.id,
            function: substitute.function,
            startDate: toCivilDate(substitute.startDate),
            endDate: toCivilDate(substitute.endDate),
          }
        : null,
    }
  })
}

export function findSeatById(db: DbClient, id: string) {
  return db.seat.findUnique({
    where: { id },
    select: { id: true, label: true },
  })
}

export function findSeatByLabel(db: DbClient, label: string) {
  return db.seat.findUnique({
    where: { label },
    select: { id: true },
  })
}

export function insertSeat(tx: Tx, label: string) {
  return tx.seat.create({
    data: { label },
    select: { id: true, label: true },
  })
}

export function updateSeat(tx: Tx, id: string, label: string) {
  return tx.seat.update({
    where: { id },
    data: { label },
    select: { id: true, label: true },
  })
}

export async function deleteMemberWithMandates(tx: Tx, memberId: string) {
  await tx.mandate.deleteMany({
    where: { memberId },
  })
  await tx.member.delete({
    where: { id: memberId },
  })
}
