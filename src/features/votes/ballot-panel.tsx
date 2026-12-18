"use client"

import { useUiText } from "@/features/ui-text"
import { ChevronDown, Info } from "lucide-react"

import type {
  BallotDetailDto,
  BallotPresenceDto,
  CastVoteInput,
} from "@/lib/api/ballots"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"

const choices = {
  FOR: "Pour",
  AGAINST: "Contre",
  ABSTAIN: "Abstention",
} as const
type Choice = CastVoteInput["choice"]

export function BallotPanel({
  ballot,
  memberId,
  canVote,
  busy,
  attendanceLink,
  onVote,
}: {
  ballot: BallotDetailDto
  memberId?: string | null
  canVote: boolean
  busy: boolean
  attendanceLink?: ReactNode
  onVote: (choice: Choice | null) => void
}) {
  const t = useUiText()
  const locked = ballot.state === "CLOSED"
  const reps = new Map(
    ballot.representatives.map((representative) => [
      representative.seatId,
      representative,
    ])
  )
  const recorded = ballot.myVote?.choice

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <h3 className="text-lg font-semibold">{t("Votes par siège")}</h3>
          <p className="text-sm leading-6 text-muted-foreground">
            {t(
              "Chaque siège dispose d'une seule voix. Gérez les présences uniquement si nécessaire."
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {attendanceLink}
          {ballot.result &&
            t("{votes} / {seats} bulletin(s) enregistré(s)", {
              votes: ballot.result.votesCast,
              seats: ballot.result.representedSeatCount,
            })}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        {ballot.seats.map((seat, index) => {
          const representative = reps.get(seat.seatId)
          const presence = ballot.presence.filter(
            (entry) => entry.seatId === seat.seatId
          )
          const ownSeat = canVote && ballot.mySeatId === seat.seatId
          const ownClosedVote =
            locked &&
            recorded &&
            memberId &&
            representative?.memberId === memberId

          return (
            <div key={seat.seatId} className={index > 0 ? "border-t" : ""}>
              <div className="flex flex-col gap-5 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground">
                    {seat.seatLabel}
                  </p>
                  <p className="text-base font-semibold">
                    {representative?.fullName ??
                      t("Aucun représentant présent")}
                  </p>
                  {representative && (
                    <p className="text-xs text-muted-foreground">
                      {t("{kind} habilité à voter", {
                        kind: t(
                          representative.mandateKind === "TITULAR"
                            ? "Titulaire"
                            : "Suppléant"
                        ),
                      })}
                    </p>
                  )}
                </div>
                {(ownSeat || ownClosedVote) && (
                  <div className="shrink-0 space-y-2">
                    {ownSeat && (
                      <>
                        <p className="text-xs text-muted-foreground lg:text-end">
                          {t("Choix du vote")}
                        </p>
                        <div
                          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border bg-muted/30 p-1"
                          role="group"
                          aria-label={t("Vote du siège {seat}", {
                            seat: seat.seatLabel,
                          })}
                        >
                          {(Object.keys(choices) as Choice[]).map((choice) => (
                            <button
                              key={choice}
                              type="button"
                              disabled={busy}
                              aria-pressed={recorded === choice}
                              title={
                                recorded === choice
                                  ? t("Retirer mon vote")
                                  : undefined
                              }
                              onClick={() =>
                                onVote(recorded === choice ? null : choice)
                              }
                              className={`min-w-[78px] rounded-lg px-3 py-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 sm:min-w-[92px] sm:text-sm ${recorded === choice ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:bg-background hover:text-foreground"}`}
                            >
                              {t(choices[choice])}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {recorded && (
                      <p className="text-xs text-muted-foreground lg:text-end">
                        {t("Vote enregistré : {vote}", {
                          vote: t(choices[recorded]),
                        })}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <details className="group border-t border-border/50 bg-muted/10 px-5 py-4 sm:px-7">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                  <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                  {t("Présences enregistrées dans la réunion")}
                </summary>
                <div className="mt-5 grid gap-6 pb-2 sm:grid-cols-2">
                  <PresenceField
                    label={t("Titulaire")}
                    participant={presence.find(
                      (entry) => entry.mandateKind === "TITULAR"
                    )}
                  />
                  <PresenceField
                    label={t("Suppléant")}
                    participant={presence.find(
                      (entry) => entry.mandateKind === "SUBSTITUTE"
                    )}
                  />
                </div>
                <p className="mt-4 text-xs leading-5 text-muted-foreground">
                  {t(
                    "Si les deux sont présents, le titulaire garde la priorité. Changer de représentant efface le vote précédent du siège."
                  )}
                </p>
              </details>
            </div>
          )
        })}
        {ballot.seats.length === 0 && (
          <p className="px-6 py-14 text-center text-sm text-muted-foreground">
            {t(
              ballot.quorum.activeSeatCount === 0
                ? "Aucun siège actif pour la date de cette réunion."
                : "Détail des sièges indisponible."
            )}
          </p>
        )}
      </div>

      <p className="flex items-start gap-2 text-xs leading-6 text-muted-foreground">
        <Info className="mt-1 size-3.5 shrink-0" />
        {t(
          locked
            ? "Le scrutin est clôturé. Les présences et les votes de ce scrutin sont figés."
            : "Les présences se modifient dans les détails de la réunion. Actualisez le scrutin pour revoir les représentants."
        )}
      </p>
    </div>
  )
}

function PresenceField({
  label,
  participant,
}: {
  label: string
  participant?: BallotPresenceDto
}) {
  const t = useUiText()
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">
          {participant?.fullName ?? "—"}
        </p>
      </div>
      {participant && (
        <Badge
          variant={participant.attendance === true ? "secondary" : "outline"}
        >
          {t(
            participant.attendance === null
              ? "Non renseigné"
              : participant.attendance
                ? "Présent"
                : "Absent"
          )}
        </Badge>
      )}
    </div>
  )
}
