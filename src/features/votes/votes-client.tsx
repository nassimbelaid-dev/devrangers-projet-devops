"use client"

import { useCallback, useDeferredValue, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import {
  CalendarDays,
  LockKeyhole,
  Plus,
  RotateCcw,
  Search,
  Vote,
} from "lucide-react"

import type { BallotSummaryDto, CastVoteInput } from "@/lib/api/ballots"
import type { AuthUser } from "@/lib/auth/permissions"
import type { ReactNode } from "react"

import {
  castMyVote,
  closeBallot,
  getBallot,
  listBallots,
  retractMyVote,
  updateBallotThresholds,
} from "@/lib/api/ballots"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { BallotPanel } from "./ballot-panel"
import { BallotQuorum } from "./ballot-quorum"
import { CreateBallotDialog } from "./create-ballot-dialog"
import { ResultsPanel } from "./results-panel"

const stateLabels = { OPEN: "Ouvert", CLOSED: "Clôturé" } as const

function readableDate(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`))
}

async function loadMetrics(signal: AbortSignal) {
  const [all, open, adopted] = await Promise.all([
    listBallots({ pageSize: 1 }, signal),
    listBallots({ state: "OPEN", pageSize: 1 }, signal),
    listBallots({ outcome: "ADOPTED", pageSize: 1 }, signal),
  ])
  return {
    total: all.page.total,
    open: open.page.total,
    adopted: adopted.page.total,
  }
}

export function VotesClient() {
  const { user } = useAuth()
  if (!user) return null
  return (
    <VotesPageContent
      key={`${user.id}:${user.role}:${user.member?.id ?? ""}`}
      user={user}
    />
  )
}

function VotesPageContent({ user }: { user: AuthUser }) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const ballotId = useSearchParams().get("ballot")
  const [search, setSearch] = useState("")
  const [state, setState] = useState<BallotSummaryDto["state"] | "all">("all")
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [pinnedId, setPinnedId] = useState<string>()
  const q = useDeferredValue(search.trim())
  const load = useCallback(
    (signal: AbortSignal) =>
      listBallots(
        { state: state === "all" ? undefined : state, q, page },
        signal
      ),
    [state, q, page]
  )
  const query = useApiQuery(load, revision)
  const metrics = useApiQuery(loadMetrics, revision)
  const metricsData = metrics.status === "ready" ? metrics.data : null
  const visible = query.status === "ready" ? query.data.data : []
  const activeId = ballotId || pinnedId || visible[0]?.id

  function select(id?: string) {
    setPinnedId(id)
    const url = new URL(window.location.href)
    if (id) url.searchParams.set("ballot", id)
    else url.searchParams.delete("ballot")
    window.history.replaceState(null, "", url)
  }

  function refresh() {
    setRevision((value) => value + 1)
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-12 pb-16 sm:space-y-14">
      <header className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
        <div className="max-w-2xl space-y-3">
          <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
            <Vote aria-hidden="true" className="size-7 text-primary" />
            {t("Votes et résultats")}
          </h1>
          <p className="text-sm leading-7 text-muted-foreground sm:text-base">
            {t("Organisez les scrutins et consultez leurs résultats.")}
          </p>
        </div>
        {hasCapability(user, "decisions.manage") && (
          <Button onClick={() => setCreateOpen(true)} className="shrink-0">
            <Plus className="mr-2 size-4" /> {t("Nouveau scrutin")}
          </Button>
        )}
      </header>

      <section
        aria-label={t("Aperçu des scrutins")}
        className="grid grid-cols-3 divide-x rounded-xl border bg-card py-6 sm:py-8"
      >
        <SmallMetric label={t("Total")} value={metricsData?.total} />
        <SmallMetric label={t("En cours")} value={metricsData?.open} />
        <SmallMetric label={t("Adoptés")} value={metricsData?.adopted} />
      </section>
      {metrics.status === "error" && (
        <ApiFeedback error={metrics.error} retry={metrics.retry} />
      )}

      <section aria-labelledby="ballots-heading" className="space-y-6">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="space-y-2">
            <h2
              id="ballots-heading"
              className="text-xl font-semibold tracking-tight"
            >
              {t("Scrutins")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t(
                "Sélectionnez une décision pour consulter ou modifier son vote."
              )}
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:flex-row md:w-auto">
            <div className="relative min-w-0 sm:w-64">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label={t("Rechercher un scrutin")}
                placeholder={t("Rechercher…")}
                className="ps-9"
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
                aria-label={t("Filtrer les scrutins")}
                className="w-full sm:w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("Tous")}</SelectItem>
                <SelectItem value="OPEN">{t("En cours")}</SelectItem>
                <SelectItem value="CLOSED">{t("Clôturés")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {query.status === "loading" && <p role="status">{t("Chargement…")}</p>}
        {query.status === "error" && (
          <ApiFeedback error={query.error} retry={query.retry} />
        )}
        {query.status === "ready" && (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((ballot) => {
                const active = activeId === ballot.id
                return (
                  <button
                    key={ballot.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(ballot.id)}
                    className={`min-w-0 rounded-xl border bg-card p-5 text-start transition-colors hover:border-foreground/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-primary/60 ring-1 ring-primary/20" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium tracking-wide text-muted-foreground">
                        {ballot.decisionReference}
                      </span>
                      <BallotState state={ballot.state} />
                    </div>
                    <p className="mt-4 line-clamp-2 min-h-10 text-sm font-medium leading-5">
                      {ballot.decisionTitle}
                    </p>
                    <p className="mt-4 text-xs text-muted-foreground">
                      {readableDate(ballot.meetingDate, lang)}
                    </p>
                  </button>
                )
              })}
              {visible.length === 0 && (
                <p className="col-span-full rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
                  {t("Aucun scrutin ne correspond à cette recherche.")}
                </p>
              )}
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
                  disabled={
                    page * query.data.page.size >= query.data.page.total
                  }
                  onClick={() => setPage(page + 1)}
                >
                  {t("Suivant")}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {activeId ? (
        <ActiveBallot
          key={activeId}
          id={activeId}
          user={user}
          onChanged={refresh}
          pinSelection={
            ballotId || pinnedId ? undefined : () => select(activeId)
          }
          clearSelection={ballotId ? () => select() : undefined}
        />
      ) : (
        query.status === "ready" &&
        !q &&
        state === "all" && (
          <div className="rounded-xl border border-dashed px-8 py-16 text-center text-sm text-muted-foreground">
            {t(
              hasCapability(user, "decisions.manage")
                ? "Créez un scrutin pour commencer."
                : "Aucun scrutin trouvé."
            )}
          </div>
        )
      )}

      {createOpen && hasCapability(user, "decisions.manage") && (
        <CreateBallotDialog
          close={() => setCreateOpen(false)}
          saved={(id) => {
            select(id)
            setCreateOpen(false)
            setSearch("")
            setState("all")
            setPage(1)
            refresh()
          }}
        />
      )}
    </div>
  )
}

function ActiveBallot({
  id,
  user,
  onChanged,
  pinSelection,
  clearSelection,
}: {
  id: string
  user: AuthUser
  onChanged: () => void
  pinSelection?: () => void
  clearSelection?: () => void
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const [tab, setTab] = useState("vote")
  const [closeOpen, setCloseOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState<{ error: unknown }>()
  const pending = useRef(false)
  const load = useCallback((signal: AbortSignal) => getBallot(id, signal), [id])
  const query = useApiQuery(load)
  const ballot = query.status === "ready" ? query.data : null
  const running =
    ballot?.state === "OPEN" && ballot.meetingStatus === "IN_PROGRESS"
  const canManage = running && hasCapability(user, "decisions.manage")

  async function mutate(operation: () => Promise<unknown>, after?: () => void) {
    if (pending.current) return
    pending.current = true
    pinSelection?.()
    setBusy(true)
    setIssue(undefined)
    try {
      await operation()
      after?.()
      query.retry()
    } catch (error) {
      setIssue({ error })
      query.retry()
    } finally {
      if (after) onChanged()
      pending.current = false
      setBusy(false)
    }
  }

  function changeVote(choice: CastVoteInput["choice"] | null) {
    if (!running || !ballot.canVote || !hasCapability(user, "ballots.vote"))
      return
    void mutate(() => (choice ? castMyVote(id, { choice }) : retractMyVote(id)))
  }

  return (
    <section
      className="space-y-9 border-t pt-10 sm:pt-12"
      aria-labelledby={ballot ? "active-ballot-heading" : undefined}
    >
      {issue && !closeOpen && <ApiFeedback error={issue.error} />}
      {query.status === "loading" && <p role="status">{t("Chargement…")}</p>}
      {query.status === "error" && (
        <div className="space-y-2">
          <ApiFeedback error={query.error} retry={query.retry} />
          {clearSelection && (
            <Button variant="outline" onClick={clearSelection}>
              {t("Fermer")}
            </Button>
          )}
        </div>
      )}
      {ballot && (
        <>
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="max-w-3xl space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  {t("Scrutin sélectionné")}
                </span>
                <BallotState state={ballot.state} />
                <Link
                  className="text-xs text-muted-foreground underline"
                  href={`/${lang}/actions?decision=${ballot.decisionId}`}
                  aria-label={t("Voir la décision")}
                >
                  {ballot.decisionReference}
                </Link>
              </div>
              <h2
                id="active-ballot-heading"
                className="text-2xl font-semibold leading-snug tracking-tight"
              >
                {ballot.decisionTitle}
              </h2>
              {ballot.decisionDescription && (
                <p className="max-w-2xl text-sm leading-7 text-muted-foreground">
                  {ballot.decisionDescription}
                </p>
              )}
              <Link
                href={`/${lang}/meetings?meeting=${ballot.meetingId}`}
                className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground hover:underline"
              >
                <CalendarDays className="size-4" /> {ballot.meetingTitle} ·{" "}
                {readableDate(ballot.meetingDate, lang)}
              </Link>
            </div>
            {ballot.state === "OPEN" && (
              <div className="flex flex-wrap gap-2 lg:justify-end">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setIssue(undefined)
                    pinSelection?.()
                    onChanged()
                    query.retry()
                  }}
                >
                  <RotateCcw className="mr-2 size-4" />{" "}
                  {t("Actualiser le scrutin")}
                </Button>
                {canManage && (
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setIssue(undefined)
                      setCloseOpen(true)
                    }}
                  >
                    <LockKeyhole className="mr-2 size-4" /> {t("Clôturer")}
                  </Button>
                )}
              </div>
            )}
          </div>

          <BallotQuorum
            ballot={ballot}
            canEdit={canManage}
            busy={busy}
            onSave={(thresholds) =>
              void mutate(() => updateBallotThresholds(id, thresholds))
            }
          />

          <Tabs value={tab} onValueChange={setTab} className="space-y-8">
            <TabsList className="h-auto w-full justify-start gap-6 rounded-none border-b bg-transparent p-0 sm:gap-10">
              <TabsTrigger
                value="vote"
                className="rounded-none border-b-2 border-transparent bg-transparent px-0 py-4 text-sm data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                {t("Présences et votes")}
              </TabsTrigger>
              <TabsTrigger
                value="resultats"
                className="rounded-none border-b-2 border-transparent bg-transparent px-0 py-4 text-sm data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
              >
                {t("Résultats")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="vote" className="mt-0">
              <BallotPanel
                ballot={ballot}
                memberId={user.member?.id}
                canVote={
                  running &&
                  ballot.canVote &&
                  hasCapability(user, "ballots.vote")
                }
                onVote={changeVote}
                busy={busy}
                attendanceLink={
                  running && hasCapability(user, "attendance.manage") ? (
                    <Button size="sm" variant="outline" asChild>
                      <Link
                        href={`/${lang}/meetings?meeting=${ballot.meetingId}&tab=participants`}
                      >
                        {t("Gérer les présences")}
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            </TabsContent>
            <TabsContent value="resultats" className="mt-0">
              <ResultsPanel ballot={ballot} />
            </TabsContent>
          </Tabs>
        </>
      )}

      <Dialog
        open={closeOpen}
        onOpenChange={(open) => {
          if (!busy) setCloseOpen(open)
        }}
      >
        <DialogContent className="gap-6 p-7 sm:max-w-lg sm:p-8">
          <DialogHeader className="space-y-3">
            <DialogTitle>{t("Clôturer le scrutin ?")}</DialogTitle>
            <DialogDescription className="leading-6">
              {t(
                "Le résultat sera calculé à partir des présences et des votes enregistrés. La clôture est définitive."
              )}
            </DialogDescription>
          </DialogHeader>
          {issue && <ApiFeedback error={issue.error} />}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setCloseOpen(false)}
            >
              {t("Annuler")}
            </Button>
            <Button
              disabled={busy || !canManage}
              onClick={() => {
                if (canManage)
                  void mutate(
                    () => closeBallot(id),
                    () => {
                      setCloseOpen(false)
                      setTab("resultats")
                    }
                  )
              }}
            >
              <LockKeyhole className="mr-2 size-4" /> {t("Clôturer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function BallotState({ state }: { state: BallotSummaryDto["state"] }) {
  const t = useUiText()
  return (
    <Badge
      variant={state === "OPEN" ? "outline" : "secondary"}
      className="font-normal"
    >
      {t(stateLabels[state])}
    </Badge>
  )
}

function SmallMetric({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="space-y-2 px-3 text-center sm:px-6">
      <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
      <p className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {value ?? "—"}
      </p>
    </div>
  )
}
