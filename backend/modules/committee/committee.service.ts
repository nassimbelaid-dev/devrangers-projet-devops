import type { Actor } from "../auth/auth.dto"
import type {
  CreateMandateInput,
  CreateMemberInput,
  CreateSeatInput,
  ListMembersQuery,
  MemberDetailDto,
  MemberDto,
  MandateDto,
  Paginated,
  SeatDto,
  UpdateMandateInput,
  UpdateMemberInput,
  UpdateSeatInput,
} from "./committee.dto"

import { readDb, runInCommitteeTransaction, type Tx } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { requireCapability } from "../auth/permissions"
import { revalidateActor } from "../auth/auth.service"
import * as repository from "./committee.repository"

/* -------------------------------- Helpers ----------------------------------- */

function mapPrismaUniqueError(error: unknown): never {
  // Contraintes d'unicité / EXCLUDE → 409
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "P2002"
  ) {
    throw Errors.validation("Conflit d'unicité (email, siège ou mandat).")
  }
  // EXCLUDE (chevauchement) → code custom ou 409
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "P2004"
  ) {
    throw new (Errors as any).conflict()(
      "Chevauchement de mandat interdit."
    ) ?? Errors.validation("Chevauchement de mandat interdit.")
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
    throw Errors.forbidden() // 404 masqué en 403 selon la politique habituelle, ou créer un notFound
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

  // Vérification email unique avant transaction
  const existing = await repository.findMemberByEmail(readDb, input.email)
  if (existing) {
    throw Errors.validation("Cet email d'annuaire est déjà utilisé.")
  }

  // Vérifier que le siège existe
  const seat = await repository.findSeatById(readDb, input.mandate.seatId)
  if (!seat) {
    throw Errors.validation("Siège introuvable.")
  }

  const memberId = await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)

    const member = await repository.insertMember(tx, {
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      notes: input.notes,
    })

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

    // TODO: audit record(tx, { operation: "MEMBER_CREATED", ... })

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
    throw Errors.forbidden()
  }

  if (input.email && input.email !== existing.email) {
    const conflict = await repository.findMemberByEmail(readDb, input.email)
    if (conflict) {
      throw Errors.validation("Cet email d'annuaire est déjà utilisé.")
    }
  }

  await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    await repository.updateMember(tx, id, input)
    // TODO: audit
  })

  const updated = await repository.findMemberById(readDb, id)
  if (!updated) throw Errors.internal()
  return updated
}

/* -------------------------------- Mandates ---------------------------------- */

export async function listMemberMandates(
  actor: Actor,
  memberId: string
): Promise<MandateDto[]> {
  const member = await repository.findMemberById(readDb, memberId)
  if (!member) throw Errors.forbidden()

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
  if (!member) throw Errors.forbidden()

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
 * Réservé à ADMIN. Refuse si le mandat est déjà référencé historiquement (MET-04).
 */
export async function updateMandate(
  actor: Actor,
  mandateId: string,
  input: UpdateMandateInput
): Promise<MandateDto> {
  await requireAdmin(actor)

  const existing = await repository.findMandateById(readDb, mandateId)
  if (!existing) throw Errors.forbidden()

  // Protection historique (MET-04)
  if (
    existing.meetingParticipations.length > 0 ||
    existing.ballotVotes.length > 0
  ) {
    throw Errors.validation(
      "Ce mandat est référencé par des données historiques et ne peut plus être modifié."
    )
  }

  if (input.seatId) {
    const seat = await repository.findSeatById(readDb, input.seatId)
    if (!seat) throw Errors.validation("Siège introuvable.")
  }

  // Vérifier cohérence des dates si les deux sont fournies
  const start = input.startDate ?? existing.startDate.toISOString().slice(0, 10)
  const end = input.endDate ?? existing.endDate.toISOString().slice(0, 10)
  if (start > end) {
    throw Errors.validation("La date de fin ne peut pas être antérieure à la date de début.")
  }

  const updated = await runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)

    try {
      return await repository.updateMandate(tx, mandateId, input)
    } catch (error) {
      mapPrismaUniqueError(error)
    }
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
    throw Errors.validation("Ce libellé de siège est déjà utilisé.")
  }

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    return repository.insertSeat(tx, input.label)
  })
}

export async function updateSeat(
  actor: Actor,
  id: string,
  input: UpdateSeatInput
): Promise<{ id: string; label: string }> {
  await requireAdmin(actor)

  const existing = await repository.findSeatById(readDb, id)
  if (!existing) throw Errors.forbidden()

  if (input.label !== existing.label) {
    const conflict = await repository.findSeatByLabel(readDb, input.label)
    if (conflict) {
      throw Errors.validation("Ce libellé de siège est déjà utilisé.")
    }
  }

  return runInCommitteeTransaction(async (tx) => {
    await revalidateActor(tx, actor)
    return repository.updateSeat(tx, id, input.label)
  })
}
