import type { DbClient, Tx } from "../db/transaction"

import * as repository from "../modules/committee/committee.repository"
import { Errors } from "../shared/errors"

/**
 * Revalide les participations aux réunions planifiées (PLANNED) après
 * modification des dates d'un mandat (MET-04 / MET-05).
 * Si le mandat ne couvre plus le jour d'une réunion planifiée, la participation
 * est retirée (ou l'opération est refusée si un scrutin/proposition dépend du contexte).
 */
export async function handleMandateDatesChanged(
  tx: Tx,
  mandate: {
    id: string
    memberId: string
    startDate: Date
    endDate: Date
  }
) {
  const newStart = mandate.startDate.toISOString().slice(0, 10)
  const newEnd = mandate.endDate.toISOString().slice(0, 10)

  const participations = await tx.meetingParticipant.findMany({
    where: { mandateId: mandate.id },
    select: {
      id: true,
      meeting: {
        select: {
          id: true,
          meetingDate: true,
          status: true,
        },
      },
    },
  })

  for (const p of participations) {
    const meetingDay = p.meeting.meetingDate.toISOString().slice(0, 10)

    if (p.meeting.status !== "PLANNED" && p.meeting.status !== "CANCELLED") {
      throw Errors.conflict(
        "Ce mandat est lié à une séance démarrée ou clôturée et ne peut plus être modifié."
      )
    }

    if (
      p.meeting.status === "PLANNED" &&
      (newStart > meetingDay || newEnd < meetingDay)
    ) {
      // Le mandat modifié ne couvre plus le jour de la réunion planifiée : retrait de la participation
      await tx.meetingParticipant.delete({
        where: { id: p.id },
      })
    }
  }
}

/**
 * Fonction réutilisable pour les modules Réunions et Scrutins (§8) :
 * Détermine le mandat applicable d'un membre à une date civile donnée (bornes inclusives).
 */
export async function getApplicableMandateForDate(
  db: DbClient,
  memberId: string,
  civilDate: string
) {
  const date = new Date(civilDate)
  const row = await db.mandate.findFirst({
    where: {
      memberId,
      startDate: { lte: date },
      endDate: { gte: date },
    },
    select: {
      id: true,
      memberId: true,
      seatId: true,
      function: true,
      kind: true,
      startDate: true,
      endDate: true,
      seat: { select: { label: true } },
    },
  })

  return row ? repository.toMandateDto(row, date) : null
}

/**
 * Fonction réutilisable pour les modules Réunions et Scrutins (§8) :
 * Retourne les sièges actifs et leurs titulaires/suppléants à une date donnée.
 */
export async function getActiveSeatsOnDate(db: DbClient, civilDate: string) {
  const seats = await repository.findSeats(db, new Date(civilDate))
  return seats.filter((s) => s.titular !== null || s.substitute !== null)
}
