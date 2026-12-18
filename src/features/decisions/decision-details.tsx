"use client"

import { useCallback } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { civilDate, statusLabels } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"

import { getDecision } from "@/lib/api/decisions"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { ConnectedBallot } from "./connected-ballot"
import { DecisionBadge } from "./decision-badge"

export function DecisionDetails({
  id,
  revision,
  onChanged,
  close,
  fromVotes = false,
}: {
  id: string
  revision: number
  onChanged: () => void
  close: () => void
  fromVotes?: boolean
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const load = useCallback(
    (signal: AbortSignal) => getDecision(id, signal),
    [id]
  )
  const query = useApiQuery(load, revision)
  const decision = query.status === "ready" ? query.data : null
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="break-words">
            {decision
              ? `${decision.reference} · ${decision.title}`
              : t("Décision")}
          </DialogTitle>
          <DialogDescription>
            {t("Délibération, provenance et résultat du scrutin.")}
          </DialogDescription>
        </DialogHeader>
        {query.status === "loading" && <p role="status">{t("Chargement…")}</p>}
        {query.status === "error" && (
          <ApiFeedback error={query.error} retry={query.retry} />
        )}
        {decision && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <DecisionBadge decision={decision} />
              <span className="text-muted-foreground">
                {civilDate(decision.decisionDate, lang)}
              </span>
              {decision.finalSource === "HISTORICAL_IMPORT" && (
                <span className="text-muted-foreground">
                  {t("Reprise historique")}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link
                className="break-words text-primary underline"
                href={`/${lang}/meetings?meeting=${decision.meetingId}`}
              >
                {decision.meetingTitle}
              </Link>
              <span className="text-muted-foreground">
                · {t(statusLabels[decision.meetingStatus])}
              </span>
              {decision.agendaProposalId && (
                <Link
                  className="text-primary underline"
                  href={`/${lang}/agenda?meeting=${decision.meetingId}&proposal=${decision.agendaProposalId}`}
                >
                  {t("Voir le point d’ordre du jour")}
                </Link>
              )}
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold">{t("Description")}</h3>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {decision.description || t("Aucune description.")}
              </p>
            </div>
            {decision.blockedReason && (
              <p className="text-sm text-muted-foreground">
                {t(
                  "Sans quorum, la décision reste en attente et aucun second scrutin ne peut être ouvert."
                )}
              </p>
            )}
            <ConnectedBallot
              decision={decision}
              onChanged={onChanged}
              showVotesLink={!fromVotes}
            />
          </>
        )}
        <DialogFooter>
          {fromVotes && decision && (
            <Button variant="outline" asChild>
              <Link href={`/${lang}/actions?decision=${decision.id}`}>
                {t("Voir la décision")}
              </Link>
            </Button>
          )}
          <Button type="button" variant="outline" onClick={close}>
            {t("Fermer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
