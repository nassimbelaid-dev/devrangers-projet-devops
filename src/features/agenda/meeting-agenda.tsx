"use client"

import { useCallback, useDeferredValue, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  agendaStatusLabels,
  civilDate,
  statusLabels,
} from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"
import {
  ArrowDown,
  ArrowUp,
  FileText,
  ListOrdered,
  Plus,
  Search,
} from "lucide-react"

import type { MeetingSummaryDto } from "@/lib/api/meetings"
import type { ReactNode } from "react"
import type { AgendaEditor } from "./agenda-form"

import {
  getOfficialMeetingAgenda,
  listMeetingProposals,
  reorderMeetingAgenda,
  reviewMeetingProposal,
  withdrawMeetingProposal,
} from "@/lib/api/meeting-agenda"
import { getMeeting } from "@/lib/api/meetings"
import { getRoleLabel, hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { AgendaForm } from "./agenda-form"

const tabs = [
  ["PROPOSED", "À examiner"],
  ["APPROVED", "Ordre du jour validé"],
  ["REJECTED", "Rejetés"],
  ["all", "Tous les points"],
] as const

type Tab = (typeof tabs)[number][0]

export function MeetingAgenda({
  id,
  picker,
  onOpenProposal,
  attachmentRevision,
}: {
  id: string
  picker: (current?: MeetingSummaryDto) => ReactNode
  onOpenProposal: (id: string) => void
  attachmentRevision: number
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const readAll = hasCapability(user, "agenda.readProposals")
  const [tab, setTab] = useState<Tab>("PROPOSED")
  const view = readAll ? tab : "APPROVED"
  const [search, setSearch] = useState("")
  const q = useDeferredValue(search.trim())
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState<AgendaEditor | null>(null)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<unknown>()

  const loadMeeting = useCallback(
    (signal: AbortSignal) => getMeeting(id, signal),
    [id]
  )
  const loadOfficial = useCallback(
    (signal: AbortSignal) => getOfficialMeetingAgenda(id, signal),
    [id]
  )
  const loadProposals = useCallback(
    (signal: AbortSignal) =>
      view === "APPROVED"
        ? Promise.resolve(null)
        : listMeetingProposals(
            id,
            { page, status: view === "all" ? undefined : view, q },
            signal
          ),
    [id, page, q, view]
  )
  const meeting = useApiQuery(loadMeeting, revision)
  const official = useApiQuery(loadOfficial, revision)
  const proposals = useApiQuery(loadProposals, revision + attachmentRevision)
  const current = meeting.status === "ready" ? meeting.data : undefined
  const approved = official.status === "ready" ? official.data : []
  const proposalPage = proposals.status === "ready" ? proposals.data : null
  const rows =
    view === "APPROVED"
      ? approved.filter((item) =>
          [item.title, item.description, item.author.fullName].some((part) =>
            part.toLocaleLowerCase(lang).includes(q.toLocaleLowerCase(lang))
          )
        )
      : (proposalPage?.data ?? [])
  const allPoints = current?.agenda ?? []
  const proposedCount = allPoints.filter(
    ({ status }) => status === "PROPOSED"
  ).length
  const rejectedCount = allPoints.filter(
    ({ status }) => status === "REJECTED"
  ).length
  const counts = {
    PROPOSED: proposedCount,
    APPROVED: approved.length,
    REJECTED: rejectedCount,
    all: allPoints.length,
  }
  const total =
    view === "APPROVED" ? rows.length : (proposalPage?.page.total ?? 0)
  const editable = current?.status === "PLANNED"
  const canPropose =
    editable && Boolean(user?.member) && hasCapability(user, "agenda.propose")
  const canReview =
    editable && Boolean(user?.member) && hasCapability(user, "agenda.review")
  const blocked = busy || Boolean(editor)

  function refresh() {
    setRevision((value) => value + 1)
  }

  function saved(
    kind: AgendaEditor["kind"] | "approve" | "withdraw" | "order"
  ) {
    setSuccess(true)
    setError(undefined)
    if (kind === "create") {
      setTab("PROPOSED")
      setSearch("")
      setPage(1)
    }
    if (
      page > 1 &&
      rows.length === 1 &&
      (kind === "withdraw" ||
        (view === "PROPOSED" && (kind === "reject" || kind === "approve")))
    )
      setPage(page - 1)
    refresh()
  }

  async function mutate(
    operation: () => Promise<unknown>,
    kind: "approve" | "withdraw" | "order"
  ) {
    if (blocked) return
    setBusy(true)
    setError(undefined)
    setSuccess(false)
    try {
      await operation()
      saved(kind)
    } catch (error) {
      setError(error)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  function move(index: number, offset: number) {
    const ids = approved.map(({ id }) => id)
    const next = index + offset
    if (index < 0 || next < 0 || next >= ids.length) return
    const [moved] = ids.splice(index, 1)
    ids.splice(next, 0, moved)
    void mutate(() => reorderMeetingAgenda(id, ids), "order")
  }

  return (
    <>
      {picker(current)}
      {meeting.status === "loading" && (
        <p role="status" className="text-sm">
          {t("Chargement…")}
        </p>
      )}
      {meeting.status === "error" && (
        <ApiFeedback error={meeting.error} retry={meeting.retry} />
      )}
      {error !== undefined && <ApiFeedback error={error} />}
      {success && (
        <p role="status" className="text-sm">
          {t("Ordre du jour mis à jour.")}
        </p>
      )}
      {current && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold">
                {current.title}
              </h2>
              <p className="text-sm text-muted-foreground">
                {civilDate(current.meetingDate, lang)} · {current.startTime} ·{" "}
                {current.location}
              </p>
              {user && (
                <p className="text-xs text-muted-foreground">
                  {user.firstName} {user.lastName} ·{" "}
                  {t(getRoleLabel(user.role))}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href={`/${lang}/meetings?meeting=${id}`}>
                  {t("Détails de la réunion")}
                </Link>
              </Button>
              {canPropose && (
                <Button
                  size="sm"
                  disabled={blocked}
                  onClick={() => setEditor({ kind: "create" })}
                >
                  <Plus className="size-4" />
                  {t("Proposer un point")}
                </Button>
              )}
            </div>
          </div>

          {!editable && (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              {t(
                "Cette réunion est {status}. Son ordre du jour est consultable, mais sa modification est désactivée dans son état actuel.",
                {
                  status: t(statusLabels[current.status]).toLocaleLowerCase(
                    lang
                  ),
                }
              )}
            </p>
          )}
          <div
            className={`grid divide-x border-b pb-4 text-center ${readAll ? "grid-cols-3" : "grid-cols-1"}`}
          >
            {(readAll ? tabs.slice(0, 3) : [tabs[1]]).map(([status, label]) => (
              <div key={status}>
                <p className="text-xs text-muted-foreground">
                  {status === "APPROVED" ? t("Validés") : t(label)}
                </p>
                <strong className="text-xl tabular-nums">
                  {counts[status]}
                </strong>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-lg font-semibold">
              {t("Points de la réunion")}
            </h2>
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="ps-9"
                aria-label={t("Rechercher un point")}
                placeholder={t("Rechercher un point…")}
                maxLength={200}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
            </div>
          </div>
          <Tabs
            value={view}
            onValueChange={(value) => {
              setTab(value as Tab)
              setPage(1)
            }}
          >
            {readAll && (
              <TabsList
                aria-label={t("Afficher les points")}
                className="h-auto max-w-full flex-wrap justify-start"
              >
                {tabs.map(([status, label]) => (
                  <TabsTrigger key={status} value={status}>
                    {t(label)} ({counts[status]})
                  </TabsTrigger>
                ))}
              </TabsList>
            )}
            <TabsContent value={view}>
              <div className="divide-y rounded-xl border bg-card">
                {view === "APPROVED" && official.status === "error" && (
                  <ApiFeedback error={official.error} retry={official.retry} />
                )}
                {view !== "APPROVED" && proposals.status === "error" && (
                  <ApiFeedback
                    error={proposals.error}
                    retry={proposals.retry}
                  />
                )}
                {(view === "APPROVED"
                  ? official.status === "loading"
                  : proposals.status === "loading") && (
                  <p role="status" className="p-5 text-sm">
                    {t("Chargement…")}
                  </p>
                )}
                {(view === "APPROVED"
                  ? official.status === "ready"
                  : proposalPage) &&
                  !rows.length && (
                    <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
                      <ListOrdered className="size-6" />
                      {t("Aucun point à afficher")}
                    </div>
                  )}
                {rows.map((item) => {
                  const rank = approved.findIndex(({ id }) => id === item.id)
                  const isOwnEditable =
                    canPropose &&
                    item.author.id === user?.member?.id &&
                    item.status !== "APPROVED"
                  return (
                    <article
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-4 p-5"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                          aria-hidden="true"
                        >
                          {rank >= 0 ? (
                            rank + 1
                          ) : (
                            <FileText className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="break-words text-sm font-semibold">
                              {item.title}
                            </h3>
                            <Badge
                              variant={
                                item.status === "REJECTED"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {t(agendaStatusLabels[item.status])}
                            </Badge>
                          </div>
                          <p className="line-clamp-2 break-words text-sm text-muted-foreground">
                            {item.description ||
                              t("Aucune description renseignée.")}
                          </p>
                          <p className="break-words text-xs text-muted-foreground">
                            {t("Proposé par {name}", {
                              name: item.author.fullName,
                            })}
                          </p>
                          {isOwnEditable &&
                            item.withdrawalBlockedByReference && (
                              <p className="text-xs text-muted-foreground">
                                {t(
                                  "Le retrait est bloqué par une référence métier."
                                )}
                              </p>
                            )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {canReview && rank >= 0 && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={t("Monter {title}", {
                                title: item.title,
                              })}
                              disabled={blocked || rank === 0}
                              onClick={() => move(rank, -1)}
                            >
                              <ArrowUp className="size-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={t("Descendre {title}", {
                                title: item.title,
                              })}
                              disabled={blocked || rank === approved.length - 1}
                              onClick={() => move(rank, 1)}
                            >
                              <ArrowDown className="size-4" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={blocked}
                          onClick={() => onOpenProposal(item.id)}
                        >
                          {t("Voir")}
                        </Button>
                        {isOwnEditable && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={blocked}
                            onClick={() => setEditor({ kind: "edit", item })}
                          >
                            {t("Modifier")}
                          </Button>
                        )}
                        {isOwnEditable &&
                          !item.withdrawalBlockedByReference && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={blocked}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    t(
                                      "Confirmer le retrait de cette proposition ?"
                                    )
                                  )
                                )
                                  void mutate(
                                    () => withdrawMeetingProposal(item.id),
                                    "withdraw"
                                  )
                              }}
                            >
                              {t("Retirer la proposition")}
                            </Button>
                          )}
                        {canReview && item.status === "PROPOSED" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={blocked}
                              onClick={() =>
                                setEditor({ kind: "reject", item })
                              }
                            >
                              {t("Rejeter")}
                            </Button>
                            <Button
                              size="sm"
                              disabled={blocked}
                              onClick={() =>
                                void mutate(
                                  () =>
                                    reviewMeetingProposal(item.id, {
                                      decision: "APPROVED",
                                    }),
                                  "approve"
                                )
                              }
                            >
                              {t("Valider")}
                            </Button>
                          </>
                        )}
                      </div>
                    </article>
                  )
                })}
                {proposalPage &&
                  (page > 1 ||
                    proposalPage.page.total > proposalPage.page.size) &&
                  view !== "APPROVED" && (
                    <div className="flex flex-wrap items-center gap-2 p-3 text-xs">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                      >
                        {t("Précédent")}
                      </Button>
                      <span>
                        {t("Page {page} sur {total}", {
                          page,
                          total: Math.max(
                            1,
                            Math.ceil(total / proposalPage.page.size)
                          ),
                        })}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page * proposalPage.page.size >= total}
                        onClick={() => setPage(page + 1)}
                      >
                        {t("Suivant")}
                      </Button>
                    </div>
                  )}
              </div>
            </TabsContent>
          </Tabs>

          {view !== "APPROVED" && (
            <section className="space-y-2 rounded-xl bg-muted/40 p-5">
              <h2 className="font-semibold">
                {t("Aperçu de l'ordre du jour validé")}
              </h2>
              {official.status === "loading" && (
                <p role="status" className="text-sm">
                  {t("Chargement…")}
                </p>
              )}
              {official.status === "error" && (
                <ApiFeedback error={official.error} retry={official.retry} />
              )}
              {official.status === "ready" &&
                (!approved.length ? (
                  <p className="text-sm text-muted-foreground">
                    {t("Aucun point validé pour cette réunion.")}
                  </p>
                ) : (
                  <ol className="space-y-1 text-sm">
                    {approved.map((item, index) => (
                      <li key={item.id} className="break-words">
                        {index + 1}. {item.title}
                      </li>
                    ))}
                  </ol>
                ))}
            </section>
          )}
        </>
      )}
      {editor && (
        <AgendaForm
          editor={editor}
          meetingId={id}
          close={() => setEditor(null)}
          onSaved={() => saved(editor.kind)}
          onConflict={refresh}
        />
      )}
    </>
  )
}
