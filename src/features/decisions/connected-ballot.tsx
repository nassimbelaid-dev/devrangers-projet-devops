"use client"

import { useCallback, useRef, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"

import type {
  BallotDetailDto,
  BallotResultDto,
  CastVoteInput,
} from "@/lib/api/ballots"
import type { DecisionDto } from "@/lib/api/decisions"
import type { FormEvent } from "react"

import {
  castMyVote,
  closeBallot,
  getBallot,
  openBallot,
  retractMyVote,
  updateBallotThresholds,
} from "@/lib/api/ballots"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ApiFeedback } from "@/components/auth/api-feedback"

const voteLabels = {
  FOR: "Pour",
  AGAINST: "Contre",
  ABSTAIN: "Abstention",
} satisfies Record<CastVoteInput["choice"], string>
const choices = Object.keys(voteLabels) as CastVoteInput["choice"][]
const outcomeLabels = {
  ADOPTED: "Adoptée",
  REJECTED: "Rejetée",
  QUORUM_NOT_REACHED: "Quorum non atteint",
} satisfies Record<BallotResultDto["outcome"], string>

export function ConnectedBallot({
  decision,
  onChanged,
  showVotesLink,
}: {
  decision: DecisionDto
  onChanged: () => void
  showVotesLink: boolean
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const [updated, setUpdated] = useState(false)
  const id = decision.ballotId
  const load = useCallback(
    (signal: AbortSignal) =>
      id ? getBallot(id, signal) : Promise.resolve(null),
    [id]
  )
  const query = useApiQuery(load)
  const ballot = query.status === "ready" ? query.data : null
  const canManage =
    decision.meetingStatus === "IN_PROGRESS" &&
    hasCapability(user, "decisions.manage")
  const canManageAttendance =
    decision.meetingStatus === "IN_PROGRESS" &&
    hasCapability(user, "attendance.manage")

  async function mutate(
    operation: () => Promise<unknown>,
    changesDecision = false
  ) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError(undefined)
    setUpdated(false)
    try {
      await operation()
      setUpdated(true)
      if (changesDecision) onChanged()
      else query.retry()
    } catch (error) {
      setError(error)
      query.retry()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <section
      className="space-y-4 rounded-lg border p-4"
      aria-label={t("Scrutin")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t("Scrutin")}</h3>
        {ballot && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {t(ballot.state === "OPEN" ? "Ouvert" : "Clôturé")}
            </Badge>
            {ballot.state === "OPEN" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={onChanged}
              >
                {t("Actualiser le scrutin")}
              </Button>
            )}
          </div>
        )}
      </div>
      {error !== undefined && <ApiFeedback error={error} />}
      {updated && (
        <p role="status" className="text-sm">
          {t("Scrutin mis à jour.")}
        </p>
      )}
      {!id &&
        (canManage && decision.status === "PENDING" ? (
          <ThresholdForm
            quorum="60"
            majority="50"
            label="Ouvrir le scrutin"
            busy={busy}
            save={(body) =>
              void mutate(() => openBallot(decision.id, body), true)
            }
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("Aucun scrutin associé.")}
          </p>
        ))}
      {id && query.status === "loading" && (
        <p role="status" className="text-sm">
          {t("Chargement…")}
        </p>
      )}
      {query.status === "error" && (
        <ApiFeedback error={query.error} retry={query.retry} />
      )}
      {ballot && (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">{t("Quorum")}</dt>
              <dd>{ballot.quorumPercent} %</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("Majorité")}</dt>
              <dd>{ballot.majorityPercent} %</dd>
            </div>
          </dl>
          <Representatives ballot={ballot} />
          {ballot.state === "OPEN" && canManageAttendance && (
            <Button size="sm" variant="ghost" asChild>
              <Link
                href={`/${lang}/meetings?meeting=${decision.meetingId}&tab=participants`}
              >
                {t("Gérer les présences")}
              </Link>
            </Button>
          )}
          {user?.role !== "admin" &&
            (ballot.state === "OPEN" || ballot.myVote) && (
              <p className="text-sm">
                {t("Mon vote")} ·{" "}
                {ballot.myVote
                  ? t(voteLabels[ballot.myVote.choice])
                  : t("Aucun vote")}
              </p>
            )}
          {ballot.state === "OPEN" && (
            <>
              {ballot.canVote && hasCapability(user, "ballots.vote") && (
                <div className="flex flex-wrap gap-2">
                  {choices.map((choice) => (
                    <Button
                      key={choice}
                      type="button"
                      size="sm"
                      disabled={busy}
                      aria-pressed={ballot.myVote?.choice === choice}
                      variant={
                        ballot.myVote?.choice === choice ? "default" : "outline"
                      }
                      onClick={() =>
                        void mutate(() => castMyVote(ballot.id, { choice }))
                      }
                    >
                      {t(voteLabels[choice])}
                    </Button>
                  ))}
                  {ballot.myVote && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        void mutate(() => retractMyVote(ballot.id))
                      }
                    >
                      {t("Retirer mon vote")}
                    </Button>
                  )}
                </div>
              )}
              {!ballot.canVote && (
                <p className="text-sm text-muted-foreground">
                  {t(
                    "Le vote est réservé aux membres présents qui représentent leur siège."
                  )}
                </p>
              )}
              {canManage && (
                <div className="space-y-3 border-t pt-3">
                  <ThresholdForm
                    key={`${ballot.quorumPercent}:${ballot.majorityPercent}`}
                    quorum={ballot.quorumPercent}
                    majority={ballot.majorityPercent}
                    label="Enregistrer les seuils"
                    busy={busy}
                    save={(body) =>
                      void mutate(() => updateBallotThresholds(ballot.id, body))
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(t("Confirmer la clôture du scrutin ?"))
                      )
                        void mutate(() => closeBallot(ballot.id), true)
                    }}
                  >
                    {t("Clôturer le scrutin")}
                  </Button>
                </div>
              )}
            </>
          )}
          {ballot.result && <BallotResult result={ballot.result} />}
          {showVotesLink && (
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/${lang}/votes?ballot=${ballot.id}`}>
                {t("Voir dans Votes et résultats")}
              </Link>
            </Button>
          )}
        </>
      )}
    </section>
  )
}

function ThresholdForm({
  quorum,
  majority,
  label,
  busy,
  save,
}: {
  quorum: string
  majority: string
  label: string
  busy: boolean
  save: (values: { quorumPercent: string; majorityPercent: string }) => void
}) {
  const t = useUiText()
  const [quorumPercent, setQuorum] = useState(quorum)
  const [majorityPercent, setMajority] = useState(majority)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy)
      save({
        quorumPercent: quorumPercent.replace(",", "."),
        majorityPercent: majorityPercent.replace(",", "."),
      })
  }

  return (
    <form className="space-y-3" onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <Label className="grid gap-2">
          {t("Seuil de quorum (%)")}
          <Input
            inputMode="decimal"
            required
            value={quorumPercent}
            maxLength={6}
            onChange={(event) => setQuorum(event.target.value)}
          />
        </Label>
        <Label className="grid gap-2">
          {t("Seuil de majorité (%)")}
          <Input
            inputMode="decimal"
            required
            value={majorityPercent}
            maxLength={6}
            onChange={(event) => setMajority(event.target.value)}
          />
        </Label>
      </fieldset>
      <Button type="submit" size="sm" disabled={busy}>
        {t(label)}
      </Button>
    </form>
  )
}

function Representatives({ ballot }: { ballot: BallotDetailDto }) {
  const t = useUiText()
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium">{t("Sièges représentés")}</p>
      {ballot.representatives.length ? (
        <ul className="space-y-1">
          {ballot.representatives.map((item) => (
            <li key={item.seatId} className="break-words">
              {item.seatLabel} · {item.fullName} ·{" "}
              {t(item.mandateKind === "TITULAR" ? "Titulaire" : "Suppléant")}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t("Aucun siège représenté.")}</p>
      )}
    </div>
  )
}

function BallotResult({ result }: { result: BallotResultDto }) {
  const t = useUiText()
  return (
    <div className="space-y-3 rounded-lg bg-muted/40 p-3 text-sm">
      <p className="font-semibold">{t(outcomeLabels[result.outcome])}</p>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt>{t("Sièges représentés")}</dt>
          <dd>
            {result.representedSeatCount} / {result.activeSeatCount}
          </dd>
        </div>
        <div>
          <dt>{t("Sièges requis pour le quorum")}</dt>
          <dd>{result.quorumMinSeats}</dd>
        </div>
        <div>
          <dt>{t("Suffrages exprimés")}</dt>
          <dd>{result.expressedCount}</dd>
        </div>
        <div>
          <dt>{t("Participation")}</dt>
          <dd>{result.participationPercent} %</dd>
        </div>
        <div>
          <dt>{t("Votes déposés")}</dt>
          <dd>{result.votesCast}</dd>
        </div>
        <div>
          <dt>{t("Votes non déposés")}</dt>
          <dd>{result.uncastCount}</dd>
        </div>
        <div>
          <dt>{t("Pour")}</dt>
          <dd>{result.forCount}</dd>
        </div>
        <div>
          <dt>{t("Contre")}</dt>
          <dd>{result.againstCount}</dd>
        </div>
        <div>
          <dt>{t("Abstentions")}</dt>
          <dd>{result.abstainCount}</dd>
        </div>
      </dl>
    </div>
  )
}
