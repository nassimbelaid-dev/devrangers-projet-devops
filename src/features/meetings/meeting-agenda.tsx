"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"

import type { AgendaProposalDto } from "@/lib/api/meeting-agenda"
import type { FormEvent } from "react"

import {
  createMeetingProposal,
  editMeetingProposal,
  getOfficialMeetingAgenda,
  listMeetingProposals,
  reorderMeetingAgenda,
  reviewMeetingProposal,
  withdrawMeetingProposal,
} from "@/lib/api/meeting-agenda"
import { getMeeting } from "@/lib/api/meetings"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { agendaStatusLabels } from "./meeting-display"

type Editor =
  | { kind: "create" }
  | { kind: "edit" | "reject"; item: AgendaProposalDto }

export function MeetingAgenda({ id }: { id: string }) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState("")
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
    (signal: AbortSignal) => listMeetingProposals(id, page, signal),
    [id, page]
  )
  const meeting = useApiQuery(loadMeeting, revision)
  const official = useApiQuery(loadOfficial, revision)
  const proposals = useApiQuery(loadProposals, revision)

  const editable =
    meeting.status === "ready" && meeting.data.status === "PLANNED"
  const canPropose =
    editable && Boolean(user?.member) && hasCapability(user, "agenda.propose")
  const canReview =
    editable && Boolean(user?.member) && hasCapability(user, "agenda.review")
  const canReadProposals = hasCapability(user, "agenda.readProposals")

  function saved() {
    setRevision((value) => value + 1)
    setFeedback("Ordre du jour mis à jour.")
  }

  async function mutate(operation: () => Promise<unknown>) {
    if (pending) return
    setPending(true)
    setFeedback("")
    setError(undefined)
    try {
      await operation()
      saved()
    } catch (error) {
      setError(error)
    } finally {
      setPending(false)
    }
  }

  function move(index: number, offset: number) {
    if (official.status !== "ready") return
    const ids = official.data.map(({ id }) => id)
    const next = index + offset
    if (next < 0 || next >= ids.length) return
    const [moved] = ids.splice(index, 1)
    ids.splice(next, 0, moved)
    void mutate(() => reorderMeetingAgenda(id, ids))
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="space-y-2">
        <Button asChild variant="outline" size="sm">
          <Link href={`/${lang}/meetings?meeting=${id}`}>
            {t("Détails de la réunion")}
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold">{t("Ordres du jour")}</h1>
        {meeting.status === "ready" && (
          <p className="break-words text-sm text-muted-foreground">
            {meeting.data.title}
          </p>
        )}
      </header>
      {meeting.status === "loading" && <p role="status">{t("Chargement…")}</p>}
      {meeting.status === "error" && (
        <ApiFeedback error={meeting.error} retry={meeting.retry} />
      )}
      {error !== undefined && <ApiFeedback error={error} />}
      {feedback && (
        <p role="status" className="text-sm">
          {t(feedback)}
        </p>
      )}
      {meeting.status === "ready" && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("Ordre du jour validé")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {official.status === "loading" && (
                <p role="status">{t("Chargement…")}</p>
              )}
              {official.status === "error" && (
                <ApiFeedback error={official.error} retry={official.retry} />
              )}
              {official.status === "ready" && !official.data.length && (
                <p className="text-sm text-muted-foreground">
                  {t("Aucun point à l'ordre du jour.")}
                </p>
              )}
              {official.status === "ready" &&
                official.data.map((item, index) => (
                  <ProposalCard key={item.id} item={item}>
                    {canReview && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending || index === 0}
                          onClick={() => move(index, -1)}
                        >
                          {t("Monter")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            pending || index === official.data.length - 1
                          }
                          onClick={() => move(index, 1)}
                        >
                          {t("Descendre")}
                        </Button>
                      </div>
                    )}
                  </ProposalCard>
                ))}
            </CardContent>
          </Card>
          {canReadProposals && (
            <Card>
              <CardHeader className="flex flex-wrap items-start justify-between gap-3 sm:flex-row">
                <CardTitle>{t("Tous les points")}</CardTitle>
                {canPropose && (
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={() => setEditor({ kind: "create" })}
                  >
                    {t("Proposer un point")}
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {proposals.status === "loading" && (
                  <p role="status">{t("Chargement…")}</p>
                )}
                {proposals.status === "error" && (
                  <ApiFeedback
                    error={proposals.error}
                    retry={proposals.retry}
                  />
                )}
                {proposals.status === "ready" && (
                  <>
                    {!proposals.data.data.length && (
                      <p className="text-sm text-muted-foreground">
                        {t("Aucun point à afficher")}
                      </p>
                    )}
                    {proposals.data.data.map((item) => {
                      const ownEditable =
                        canPropose &&
                        item.author.id === user?.member?.id &&
                        item.status !== "APPROVED"
                      return (
                        <ProposalCard key={item.id} item={item}>
                          <div className="flex flex-wrap gap-2">
                            {ownEditable && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={pending}
                                  onClick={() =>
                                    setEditor({ kind: "edit", item })
                                  }
                                >
                                  {t("Modifier")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={pending}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        t(
                                          "Confirmer le retrait de cette proposition ?"
                                        )
                                      )
                                    ) {
                                      void mutate(async () => {
                                        await withdrawMeetingProposal(item.id)
                                        if (
                                          page > 1 &&
                                          proposals.data.data.length === 1
                                        )
                                          setPage(page - 1)
                                      })
                                    }
                                  }}
                                >
                                  {t("Retirer la proposition")}
                                </Button>
                              </>
                            )}
                            {canReview && item.status === "PROPOSED" && (
                              <>
                                <Button
                                  size="sm"
                                  disabled={pending}
                                  onClick={() =>
                                    void mutate(() =>
                                      reviewMeetingProposal(item.id, {
                                        decision: "APPROVED",
                                      })
                                    )
                                  }
                                >
                                  {t("Valider")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={pending}
                                  onClick={() =>
                                    setEditor({ kind: "reject", item })
                                  }
                                >
                                  {t("Rejeter")}
                                </Button>
                              </>
                            )}
                          </div>
                        </ProposalCard>
                      )
                    })}
                    {(page > 1 ||
                      proposals.data.page.total > proposals.data.page.size) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={page < 2}
                          onClick={() => setPage(page - 1)}
                        >
                          {t("Précédent")}
                        </Button>
                        <span className="text-sm">
                          {t("Page {page} sur {total}", {
                            page,
                            total: Math.max(
                              1,
                              Math.ceil(
                                proposals.data.page.total /
                                  proposals.data.page.size
                              )
                            ),
                          })}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            page * proposals.data.page.size >=
                            proposals.data.page.total
                          }
                          onClick={() => setPage(page + 1)}
                        >
                          {t("Suivant")}
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
      {editor && (
        <ProposalEditor
          editor={editor}
          meetingId={id}
          close={() => setEditor(null)}
          onSaved={saved}
        />
      )}
    </div>
  )
}

function ProposalCard({
  item,
  children,
}: {
  item: AgendaProposalDto
  children?: React.ReactNode
}) {
  const t = useUiText()
  return (
    <article className="space-y-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words font-medium">
          {item.sortOrder === null ? "" : `${item.sortOrder}. `}
          {item.title}
        </h3>
        <Badge variant="outline">{t(agendaStatusLabels[item.status])}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("Proposé par {name}", { name: item.author.fullName })}
      </p>
      {item.description && (
        <p className="whitespace-pre-wrap break-words">{item.description}</p>
      )}
      {item.reviewNote && (
        <p className="break-words text-muted-foreground">
          {t("Motif du rejet")} · {item.reviewNote}
        </p>
      )}
      {item.attachments.map((file) => (
        <p key={file.id} className="break-words text-muted-foreground">
          {file.originalName}
        </p>
      ))}
      {children}
    </article>
  )
}

function ProposalEditor({
  editor,
  meetingId,
  close,
  onSaved,
}: {
  editor: Editor
  meetingId: string
  close: () => void
  onSaved: () => void
}) {
  const t = useUiText()
  const [title, setTitle] = useState(
    editor.kind === "edit" ? editor.item.title : ""
  )
  const [description, setDescription] = useState(
    editor.kind === "edit" ? editor.item.description : ""
  )
  const [reviewNote, setReviewNote] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(undefined)
    try {
      if (editor.kind === "create")
        await createMeetingProposal(meetingId, { title, description })
      else if (editor.kind === "edit")
        await editMeetingProposal(editor.item.id, { title, description })
      else
        await reviewMeetingProposal(editor.item.id, {
          decision: "REJECTED",
          reviewNote,
        })
      onSaved()
      close()
    } catch (error) {
      setError(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t(
              editor.kind === "reject"
                ? "Rejeter"
                : editor.kind === "edit"
                  ? "Modifier"
                  : "Proposer un point"
            )}
          </DialogTitle>
          <DialogDescription>{t("Ordre du jour")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <fieldset disabled={pending} className="min-w-0 space-y-3">
            {editor.kind === "reject" ? (
              <div className="space-y-2">
                <Label htmlFor="meeting-agenda-reason">
                  {t("Motif du rejet")}
                </Label>
                <Textarea
                  id="meeting-agenda-reason"
                  required
                  maxLength={2000}
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="meeting-agenda-title">{t("Titre *")}</Label>
                  <Input
                    id="meeting-agenda-title"
                    required
                    maxLength={250}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meeting-agenda-description">
                    {t("Description")}
                  </Label>
                  <Textarea
                    id="meeting-agenda-description"
                    maxLength={10000}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
              </>
            )}
          </fieldset>
          {error !== undefined && <ApiFeedback error={error} />}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {t("Annuler")}
            </Button>
            <Button type="submit" disabled={pending}>
              {t(
                pending
                  ? "Opération en cours…"
                  : editor.kind === "reject"
                    ? "Rejeter"
                    : "Enregistrer"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
