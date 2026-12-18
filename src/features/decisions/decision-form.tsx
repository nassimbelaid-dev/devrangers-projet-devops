"use client"

import { useCallback, useState } from "react"
import { useParams } from "next/navigation"
import { civilDate } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"

import type { DecisionDto } from "@/lib/api/decisions"
import type { FormEvent } from "react"

import { createDecision } from "@/lib/api/decisions"
import { getOfficialMeetingAgenda } from "@/lib/api/meeting-agenda"
import { getMeeting, listMeetings } from "@/lib/api/meetings"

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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"

export function DecisionForm({
  initialMeetingId,
  close,
  saved,
}: {
  initialMeetingId?: string
  close: () => void
  saved: (decision: DecisionDto) => void
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const [meetingId, setMeetingId] = useState(initialMeetingId ?? "")
  const [page, setPage] = useState(1)
  const [proposalId, setProposalId] = useState("none")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  const loadMeetings = useCallback(
    (signal: AbortSignal) =>
      listMeetings({ status: "IN_PROGRESS", page }, signal),
    [page]
  )
  const loadMeeting = useCallback(
    (signal: AbortSignal) =>
      meetingId ? getMeeting(meetingId, signal) : Promise.resolve(null),
    [meetingId]
  )
  const loadAgenda = useCallback(
    (signal: AbortSignal) =>
      meetingId
        ? getOfficialMeetingAgenda(meetingId, signal)
        : Promise.resolve([]),
    [meetingId]
  )
  const meetings = useApiQuery(loadMeetings)
  const meeting = useApiQuery(loadMeeting)
  const agenda = useApiQuery(loadAgenda)
  const selected = meeting.status === "ready" ? meeting.data : null
  const live = selected?.status === "IN_PROGRESS"
  const meetingPage = meetings.status === "ready" ? meetings.data : null
  const rows = meetingPage?.data ?? []
  const choices =
    selected && !rows.some(({ id }) => id === selected.id)
      ? [selected, ...rows]
      : rows

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!live || pending || !title.trim()) return
    setPending(true)
    setError(undefined)
    try {
      saved(
        await createDecision(meetingId, {
          title: title.trim(),
          description: description.trim(),
          agendaProposalId: proposalId === "none" ? null : proposalId,
        })
      )
    } catch (error) {
      setError(error)
      meeting.retry()
      agenda.retry()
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
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Nouvelle décision")}</DialogTitle>
          <DialogDescription>
            {t(
              "La référence, la date et le statut initial sont attribués par le serveur."
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} aria-busy={pending}>
          <fieldset disabled={pending} className="min-w-0 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="decision-title">
                {t("Intitulé de la décision *")}
              </Label>
              <Input
                id="decision-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={250}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="decision-meeting">
                {t("Réunion concernée *")}
              </Label>
              <Select
                value={meetingId}
                onValueChange={(value) => {
                  setMeetingId(value)
                  setProposalId("none")
                  setError(undefined)
                }}
              >
                <SelectTrigger id="decision-meeting">
                  <SelectValue placeholder={t("Sélectionner une réunion")} />
                </SelectTrigger>
                <SelectContent>
                  {choices.map((item) => (
                    <SelectItem
                      key={item.id}
                      value={item.id}
                      disabled={item.status !== "IN_PROGRESS"}
                    >
                      {item.title} · {civilDate(item.meetingDate, lang)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {meetings.status === "loading" && (
                <p role="status" className="text-sm">
                  {t("Chargement…")}
                </p>
              )}
              {meetings.status === "error" && (
                <ApiFeedback error={meetings.error} retry={meetings.retry} />
              )}
              {meetingPage && !meetingPage.page.total && !live && (
                <p className="text-sm text-muted-foreground">
                  {t("Aucune réunion en cours.")}
                </p>
              )}
              {meetingPage &&
                (page > 1 ||
                  meetingPage.page.total > meetingPage.page.size) && (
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
                        page * meetingPage.page.size >= meetingPage.page.total
                      }
                      onClick={() => setPage(page + 1)}
                    >
                      {t("Suivant")}
                    </Button>
                  </div>
                )}
              {meeting.status === "error" && (
                <ApiFeedback error={meeting.error} retry={meeting.retry} />
              )}
              {selected && !live && (
                <p className="text-sm text-muted-foreground">
                  {t(
                    "Une décision ne peut être créée que pendant une réunion en cours"
                  )}
                </p>
              )}
            </div>
            {live && (
              <div className="space-y-2">
                <Label htmlFor="decision-agenda">
                  {t("Point validé (facultatif)")}
                </Label>
                <Select
                  value={proposalId}
                  onValueChange={setProposalId}
                  disabled={agenda.status !== "ready"}
                >
                  <SelectTrigger id="decision-agenda">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {t("Aucun point associé")}
                    </SelectItem>
                    {agenda.status === "ready" &&
                      agenda.data.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.title}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {agenda.status === "loading" && (
                  <p role="status" className="text-sm">
                    {t("Chargement…")}
                  </p>
                )}
                {agenda.status === "error" && (
                  <ApiFeedback error={agenda.error} retry={agenda.retry} />
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="decision-description">{t("Description")}</Label>
              <Textarea
                id="decision-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={4}
                maxLength={10000}
              />
            </div>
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
            <Button
              type="submit"
              disabled={
                !title.trim() ||
                !live ||
                pending ||
                (proposalId !== "none" && agenda.status !== "ready")
              }
            >
              {t(pending ? "Opération en cours…" : "Créer la décision")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
