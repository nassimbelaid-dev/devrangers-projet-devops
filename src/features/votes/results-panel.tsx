"use client"

import { useUiText } from "@/features/ui-text"
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  XCircle,
} from "lucide-react"

import type { BallotDetailDto, BallotResultDto } from "@/lib/api/ballots"

import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const outcomes = {
  ADOPTED: { label: "Adoptée", icon: CheckCircle2 },
  REJECTED: { label: "Rejetée", icon: XCircle },
  QUORUM_NOT_REACHED: { label: "Quorum non atteint", icon: AlertCircle },
} satisfies Record<
  BallotResultDto["outcome"],
  { label: string; icon: typeof CircleHelp }
>

export function ResultsPanel({ ballot }: { ballot: BallotDetailDto }) {
  const t = useUiText()
  const result = ballot.state === "CLOSED" ? ballot.result : null
  const outcome = result && outcomes[result.outcome]
  const ResultIcon = outcome ? outcome.icon : CircleHelp
  const reps = new Map(
    ballot.representatives.map((representative) => [
      representative.seatId,
      representative,
    ])
  )

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold">{t("Résultat du scrutin")}</h3>
        <p className="text-sm text-muted-foreground">
          {t("Répartition des bulletins et état de la décision.")}
        </p>
      </div>

      <section
        className="flex flex-col gap-5 rounded-2xl border bg-card p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8"
        aria-label={t("Issue du scrutin")}
      >
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
          <ResultIcon className="size-5 text-foreground" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            {t(outcome ? "Résultat définitif" : "En attente de clôture")}
          </p>
          {outcome && (
            <p className="text-xl font-semibold tracking-tight">
              {t(outcome.label)}
            </p>
          )}
          <p className="text-sm leading-6 text-muted-foreground">
            {result
              ? describeOutcome(result, t)
              : t(
                  "Les décomptes sont disponibles après la clôture du scrutin."
                )}
          </p>
        </div>
      </section>

      {result && <VoteDistribution result={result} />}

      <section className="space-y-4" aria-labelledby="quorum-summary-heading">
        <h4 id="quorum-summary-heading" className="text-sm font-semibold">
          {t("Participation et quorum")}
        </h4>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border bg-card p-6 sm:p-7">
          <span className="text-2xl font-semibold tracking-tight">
            {ballot.quorum.participationPercent} %
          </span>
          <div className="flex-1 text-sm leading-6 text-muted-foreground">
            {t(
              "{represented} sièges représentés sur {active} · Seuil requis : {count} sièges ({percent} %)",
              {
                represented: ballot.quorum.representedSeatCount,
                active: ballot.quorum.activeSeatCount,
                count: ballot.quorum.quorumMinSeats,
                percent: ballot.quorumPercent,
              }
            )}
          </div>
          <Badge
            variant={ballot.quorum.quorumReached ? "secondary" : "outline"}
          >
            {t(
              ballot.quorum.quorumReached
                ? "Quorum atteint"
                : "Quorum non atteint"
            )}
          </Badge>
        </div>
      </section>

      <details className="group overflow-hidden rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-sm font-medium hover:bg-muted/30 [&::-webkit-details-marker]:hidden sm:px-8">
          {t("Représentants par siège")}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="overflow-x-auto border-t px-2 pb-3 sm:px-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Siège")}</TableHead>
                <TableHead>{t("Représentant")}</TableHead>
                <TableHead>{t("Qualité")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ballot.seats.map((seat) => {
                const representative = reps.get(seat.seatId)
                return (
                  <TableRow key={seat.seatId}>
                    <TableCell className="font-medium">
                      {seat.seatLabel}
                    </TableCell>
                    <TableCell>{representative?.fullName ?? "—"}</TableCell>
                    <TableCell>
                      {representative
                        ? t(
                            representative.mandateKind === "TITULAR"
                              ? "Titulaire"
                              : "Suppléant"
                          )
                        : "—"}
                    </TableCell>
                  </TableRow>
                )
              })}
              {ballot.seats.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-muted-foreground">
                    {t("Aucun siège représenté.")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </details>
    </div>
  )
}

function describeOutcome(
  result: BallotResultDto,
  t: ReturnType<typeof useUiText>
) {
  if (result.outcome === "QUORUM_NOT_REACHED")
    return t(
      "Le nombre de sièges représentés ne permet pas de valider la décision."
    )
  const text =
    result.outcome === "ADOPTED"
      ? "Les voix Pour dépassent le seuil de majorité requis ({percent} % des suffrages exprimés)."
      : "Les voix Pour ne dépassent pas le seuil de majorité requis ({percent} % des suffrages exprimés)."
  return t(text, { percent: result.majorityPercent })
}

function VoteDistribution({ result }: { result: BallotResultDto }) {
  const t = useUiText()
  const votes = [
    { label: t("Pour"), count: result.forCount, color: "bg-emerald-500" },
    { label: t("Contre"), count: result.againstCount, color: "bg-rose-500" },
    {
      label: t("Abstention"),
      count: result.abstainCount,
      color: "bg-amber-500",
    },
  ]
  return (
    <section className="space-y-6" aria-label={t("Répartition des voix")}>
      <div className="grid grid-cols-3 divide-x rounded-xl border bg-card py-6">
        {votes.map(({ label, count }) => (
          <div key={label} className="space-y-2 px-3 text-center sm:px-6">
            <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
            <p className="text-2xl font-semibold sm:text-3xl">{count}</p>
          </div>
        ))}
      </div>
      <div className="space-y-5 rounded-2xl border bg-card px-6 py-7 sm:px-8 sm:py-8">
        <h4 className="text-sm font-semibold">
          {t("Répartition des bulletins")}
        </h4>
        {votes.map(({ label, count, color }) => {
          const percent = result.votesCast
            ? Math.round((count * 100) / result.votesCast)
            : 0
          return (
            <div key={label} className="space-y-3">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span>{label}</span>
                <span className="font-medium tabular-nums">
                  {count}{" "}
                  <span className="font-normal text-muted-foreground">
                    · {percent} %
                  </span>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${color} transition-all`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )
        })}
        <p className="pt-2 text-xs text-muted-foreground">
          {t(
            "{count} bulletins enregistrés · {uncast} siège(s) représenté(s) sans bulletin",
            { count: result.votesCast, uncast: result.uncastCount }
          )}
        </p>
      </div>
    </section>
  )
}
