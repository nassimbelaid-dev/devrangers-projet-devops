import type { Actor } from "../auth/auth.dto"
import type {
  CreateMandateInput,
  CreateMemberInput,
  CreateSeatInput,
  ListMembersQuery,
  MandateDto,
  MemberDetailDto,
  MemberDto,
  Paginated,
  SeatDto,
  UpdateMandateInput,
  UpdateMemberInput,
  UpdateSeatInput,
} from "./committee.dto"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { handleMandateDatesChanged } from "../../workflows/mandate-changes"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import * as repository from "./committee.repository"

/* -------------------------------- Helpers ----------------------------------- */

function mapPrismaUniqueError(error: unknown): never {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: string }).code
    const message =
      "message" in error &&
      typeof (error as { message: unknown }).message === "string"
        ? (error as { message: string }).message
        : ""

    if (code === "P2002") {
      throw Errors.conflict("Conflit d'unicité (email, siège ou mandat).")
    }
    // EXCLUDE (chevauchement) ou CHECK (Prisma renvoie P2004, P2039 ou le code PG 23P01)
    if (
      code === "P2004" ||
      code === "P2039" ||
      code === "23P01" ||
      message.includes("23P01") ||
      message.includes("no_overlap")
    ) {
      throw Errors.conflict("Chevauchement de mandat interdit.")
    }
  }
  throw error
}

async function requireAdmin(actor: Actor) {
  requireCapability(actor, "accounts.administer")
}

/* -------------------------------- Members ----------------------------------- */

export async function listMembers(
  actor: Actor,
  query: ListMembersQuery
): Promise<Paginated<MemberDto>> {
  // Lecture : tous les rôles authentifiés peuvent consulter l'annuaire
  const { total, rows } = await repository.findMembers(readDb, {
    q: query.q,
    function: query.function,
    kind: query.kind,
    seatId: query.seatId,
    status: query.status,
    page: query.page,
    pageSize: query.pageSize,
  })

  return {
    data: rows,
    page: {
      number: query.page,
      size: query.pageSize,
      total,
    },
  }
}

export async function getMember(
  actor: Actor,
  id: string
): Promise<MemberDetailDto> {
  const member = await repository.findMemberById(readDb, id)
  if (!member) {
    throw Errors.notFound()
  }
  return member
}

/**
 * Création atomique membre + premier mandat (MET-03).
 * Réservé à ADMIN.
 */
export async function createMember(
  actor: Actor,
  input: CreateMemberInput
): Promise<MemberDetailDto> {
  await requireAdmin(actor)

  const existing = await repository.findMemberByEmail(readDb, input.email)
  if (existing) {
    throw Errors.conflict("Cet email d'annuaire est déjà utilisé.")
  }

  const seat = await repository.findSeatById(readDb, input.mandate.seatId)
  if (!seat) {
    throw Errors.validation("Siège introuvable.")
  }

  const memberId = await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)

    let member: { id: string }
    try {
      member = await repository.insertMember(tx, {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        notes: input.notes,
      })
    } catch (error) {
      mapPrismaUniqueError(error)
    }

    try {
      await repository.insertMandate(tx, {
        memberId: member.id,
        seatId: input.mandate.seatId,
        function: input.mandate.function,
        kind: input.mandate.kind,
        startDate: input.mandate.startDate,
        endDate: input.mandate.endDate,
      })
    } catch (error) {
      mapPrismaUniqueError(error)
    }

    return member.id
  })

  const created = await repository.findMemberById(readDb, memberId)
  if (!created) throw Errors.internal()
  return created
}

/**
 * Modification des informations d'annuaire.
 * Réservé à ADMIN.
 */
export async function updateMember(
  actor: Actor,
  id: string,
  input: UpdateMemberInput
): Promise<MemberDetailDto> {
  await requireAdmin(actor)

  const existing = await repository.findMemberById(readDb, id)
  if (!existing) {
    throw Errors.notFound()
  }

  if (input.email && input.email !== existing.email) {
    const conflict = await repository.findMemberByEmail(readDb, input.email)
    if (conflict) {
      throw Errors.conflict("Cet email d'annuaire est déjà utilisé.")
    }
  }

  await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    try {
      await repository.updateMember(tx, id, input)
    } catch (error) {
      mapPrismaUniqueError(error)
    }
  })

  const updated = await repository.findMemberById(readDb, id)
  if (!updated) throw Errors.internal()
  return updated
}

/**
 * Suppression physique d'un membre uniquement s'il n'est référencé par aucune
 * donnée métier (compte, participation, action, proposition, vote) (MET-04).
 * Réservé à ADMIN.
 */
export async function deleteMember(actor: Actor, id: string): Promise<void> {
  await requireAdmin(actor)

  const existing = await repository.findMemberById(readDb, id)
  if (!existing) {
    throw Errors.notFound()
  }

  if (existing.account) {
    throw Errors.conflict(
      "Impossible de supprimer un membre rattaché à un compte utilisateur."
    )
  }

  const referenced = await repository.isMemberReferenced(readDb, id)
  if (referenced) {
    throw Errors.conflict(
      "Ce membre est référencé par des réunions, actions ou propositions et ne peut pas être supprimé."
    )
  }

  await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)

    const stillReferenced = await repository.isMemberReferenced(tx, id)
    if (stillReferenced) {
      throw Errors.conflict(
        "Ce membre est référencé par des données métier et ne peut pas être supprimé."
      )
    }

    await repository.deleteMemberWithMandates(tx, id)
  })
}

/* -------------------------------- Mandates ---------------------------------- */

export async function listMemberMandates(
  actor: Actor,
  memberId: string
): Promise<MandateDto[]> {
  const member = await repository.findMemberById(readDb, memberId)
  if (!member) throw Errors.notFound()

  const rows = await repository.findMandatesByMember(readDb, memberId)
  return rows.map((r) => repository.toMandateDto(r))
}

/**
 * Ajout / renouvellement d'un mandat.
 * Réservé à ADMIN. Ne réécrit jamais un mandat existant (MET-03).
 */
export async function createMandate(
  actor: Actor,
  memberId: string,
  input: CreateMandateInput
): Promise<MandateDto> {
  await requireAdmin(actor)

  const member = await repository.findMemberById(readDb, memberId)
  if (!member) throw Errors.notFound()

  const seat = await repository.findSeatById(readDb, input.seatId)
  if (!seat) throw Errors.validation("Siège introuvable.")

  const mandate = await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)

    try {
      return await repository.insertMandate(tx, {
        memberId,
        seatId: input.seatId,
        function: input.function,
        kind: input.kind,
        startDate: input.startDate,
        endDate: input.endDate,
      })
    } catch (error) {
      mapPrismaUniqueError(error)
    }
  })

  return repository.toMandateDto(mandate)
}

/**
 * Modification d'un mandat (dans les limites autorisées).
 * Réservé à ADMIN. Refuse si le mandat est déjà référencé historiquement (MET-04)
 * et revalide les réunions planifiées via le workflow mandate-changes.
 */
export async function updateMandate(
  actor: Actor,
  mandateId: string,
  input: UpdateMandateInput
): Promise<MandateDto> {
  await requireAdmin(actor)

  const existing = await repository.findMandateById(readDb, mandateId)
  if (!existing) throw Errors.notFound()

  // Protection historique (MET-04)
  if (
    existing.meetingParticipations.length > 0 ||
    existing.ballotVotes.length > 0
  ) {
    throw Errors.conflict(
      "Ce mandat est référencé par des données historiques et ne peut plus être modifié."
    )
  }

  if (input.seatId) {
    const seat = await repository.findSeatById(readDb, input.seatId)
    if (!seat) throw Errors.validation("Siège introuvable.")
  }

  // Vérifier cohérence des dates
  const start = input.startDate ?? existing.startDate.toISOString().slice(0, 10)
  const end = input.endDate ?? existing.endDate.toISOString().slice(0, 10)
  if (start > end) {
    throw Errors.validation(
      "La date de fin ne peut pas être antérieure à la date de début."
    )
  }

  const updated = await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)

    let row
    try {
      row = await repository.updateMandate(tx, mandateId, input)
    } catch (error) {
      mapPrismaUniqueError(error)
    }

    // Coordination avec les réunions planifiées (MET-04 / MET-05)
    await handleMandateDatesChanged(tx, {
      id: row.id,
      memberId: row.memberId,
      startDate: row.startDate,
      endDate: row.endDate,
    })

    return row
  })

  return repository.toMandateDto(updated)
}

/* -------------------------------- Seats ------------------------------------- */

export async function listSeats(
  actor: Actor,
  asOf?: string
): Promise<SeatDto[]> {
  const date = asOf ? new Date(asOf) : undefined
  return repository.findSeats(readDb, date)
}

export async function createSeat(
  actor: Actor,
  input: CreateSeatInput
): Promise<{ id: string; label: string }> {
  await requireAdmin(actor)

  const existing = await repository.findSeatByLabel(readDb, input.label)
  if (existing) {
    throw Errors.conflict("Ce libellé de siège est déjà utilisé.")
  }

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    try {
      return await repository.insertSeat(tx, input.label)
    } catch (error) {
      mapPrismaUniqueError(error)
    }
  })
}

export async function updateSeat(
  actor: Actor,
  id: string,
  input: UpdateSeatInput
): Promise<{ id: string; label: string }> {
  await requireAdmin(actor)

  const existing = await repository.findSeatById(readDb, id)
  if (!existing) throw Errors.notFound()

  if (input.label !== existing.label) {
    const conflict = await repository.findSeatByLabel(readDb, input.label)
    if (conflict) {
      throw Errors.conflict("Ce libellé de siège est déjà utilisé.")
    }
  }

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    try {
      return await repository.updateSeat(tx, id, input.label)
    } catch (error) {
      mapPrismaUniqueError(error)
    }
  })
}
