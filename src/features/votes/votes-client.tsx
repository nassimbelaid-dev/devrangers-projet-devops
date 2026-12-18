"use client"

import { useCallback, useDeferredValue, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { DecisionDetails } from "@/features/decisions/decision-details"
import { useUiText } from "@/features/ui-text"
import { Plus, Search, Vote } from "lucide-react"

import type { BallotSummaryDto } from "@/lib/api/ballots"

import { getBallot, listBallots } from "@/lib/api/ballots"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ApiFeedback } from "@/components/auth/api-feedback"

const stateLabels = { OPEN: "Ouvert", CLOSED: "Clôturé" } as const
const outcomeLabels = {
  ADOPTED: "Adoptée",
  REJECTED: "Rejetée",
  QUORUM_NOT_REACHED: "Quorum non atteint",
} as const

export function VotesClient() {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const params = useSearchParams()
  const ballotId = params.get("ballot")
  const [page, setPage] = useState(1)
  const [state, setState] = useState<BallotSummaryDto["state"] | "all">("all")
  const [search, setSearch] = useState("")
  const [revision, setRevision] = useState(0)
  const q = useDeferredValue(search.trim())
  const load = useCallback(
    (signal: AbortSignal) =>
      listBallots(
        { state: state === "all" ? undefined : state, q, page },
        signal
      ),
    [state, q, page]
  )
  const loadBallot = useCallback(
    (signal: AbortSignal) =>
      ballotId ? getBallot(ballotId, signal) : Promise.resolve(null),
    [ballotId]
  )
  const query = useApiQuery(load, revision)
  const selected = useApiQuery(loadBallot)

  function select(id?: string) {
    const url = new URL(window.location.href)
    if (id) url.searchParams.set("ballot", id)
    else url.searchParams.delete("ballot")
    window.history.replaceState(null, "", url)
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Vote className="size-6" />
          {t("Votes et résultats")}
        </h1>
        {hasCapability(user, "decisions.manage") && (
          <Button asChild>
            <Link href={`/${lang}/actions?view=decisions`}>
              <Plus className="size-4" />
              {t("Choisir une décision à soumettre au vote")}
            </Link>
          </Button>
        )}
      </header>
      <div className="flex flex-wrap gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="absolute start-3 top-2.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            className="ps-9"
            aria-label={t("Rechercher")}
            value={search}
            maxLength={200}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
        </div>
        <Select
          value={state}
          onValueChange={(value: typeof state) => {
            setState(value)
            setPage(1)
          }}
        >
          <SelectTrigger
            aria-label={t("Filtrer par statut")}
            className="w-full sm:w-48"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("Tous les scrutins")}</SelectItem>
            <SelectItem value="OPEN">{t("Ouvert")}</SelectItem>
            <SelectItem value="CLOSED">{t("Clôturé")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {query.status === "loading" && (
        <p role="status" className="text-sm">
          {t("Chargement…")}
        </p>
      )}
      {query.status === "error" && (
        <ApiFeedback error={query.error} retry={query.retry} />
      )}
      {query.status === "ready" && (
        <>
          {!query.data.data.length && (
            <p className="text-sm text-muted-foreground">
              {t("Aucun scrutin trouvé.")}
            </p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {query.data.data.map((ballot) => (
              <Card key={ballot.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-muted-foreground">
                      {ballot.decisionReference}
                    </p>
                    <h2 className="break-words font-medium">
                      {ballot.decisionTitle}
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">
                        {t(stateLabels[ballot.state])}
                      </Badge>
                      {ballot.outcome && (
                        <Badge variant="secondary">
                          {t(outcomeLabels[ballot.outcome])}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => select(ballot.id)}
                  >
                    {t("Voir le scrutin")}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          {(page > 1 || query.data.page.total > query.data.page.size) && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t("Précédent")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page * query.data.page.size >= query.data.page.total}
                onClick={() => setPage(page + 1)}
              >
                {t("Suivant")}
              </Button>
            </div>
          )}
        </>
      )}
      {ballotId && selected.status === "loading" && (
        <p role="status" className="text-sm">
          {t("Chargement…")}
        </p>
      )}
      {ballotId && selected.status === "error" && (
        <div className="space-y-2">
          <ApiFeedback error={selected.error} retry={selected.retry} />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => select()}
          >
            {t("Fermer")}
          </Button>
        </div>
      )}
      {ballotId && selected.status === "ready" && selected.data && (
        <DecisionDetails
          key={ballotId}
          id={selected.data.decisionId}
          revision={revision}
          fromVotes
          onChanged={() => setRevision((value) => value + 1)}
          close={() => select()}
        />
      )}
    </div>
  )
}
