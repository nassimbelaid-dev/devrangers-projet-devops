"use client"

import { useCallback, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { agendaStatusLabels } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"
import { FileText } from "lucide-react"

import type { AgendaProposalDto } from "@/lib/api/meeting-agenda"

import { fileAccept, validateFileSelection } from "@/lib/api/files"
import {
  addAgendaAttachment,
  getOfficialMeetingAgenda,
} from "@/lib/api/meeting-agenda"
import { getMeeting } from "@/lib/api/meetings"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { FileDownload } from "@/components/committee-ui/file-download"

export function AgendaDetails({
  item,
  meetingTitle,
  close,
  onAttachmentAdded,
}: {
  item: AgendaProposalDto | null
  meetingTitle?: string
  close: () => void
  onAttachmentAdded: () => void
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const [file, setFile] = useState<File>()
  const [validation, setValidation] = useState("")
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const attachmentMeetingId =
    item &&
    user?.member?.id === item.author.id &&
    hasCapability(user, "agenda.propose") &&
    (item.status === "PROPOSED" || item.status === "REJECTED")
      ? item.meetingId
      : null
  const loadMeeting = useCallback(
    (signal: AbortSignal) =>
      attachmentMeetingId
        ? getMeeting(attachmentMeetingId, signal)
        : Promise.resolve(null),
    [attachmentMeetingId]
  )
  const meeting = useApiQuery(loadMeeting)
  const approvedMeetingId = item?.status === "APPROVED" ? item.meetingId : null
  const loadOfficial = useCallback(
    (signal: AbortSignal) =>
      approvedMeetingId
        ? getOfficialMeetingAgenda(approvedMeetingId, signal)
        : Promise.resolve([]),
    [approvedMeetingId]
  )
  const official = useApiQuery(loadOfficial)
  if (!item) return null
  const proposalId = item.id
  const mayUpload =
    meeting.status === "ready" && meeting.data?.status === "PLANNED"

  async function upload() {
    if (pending.current || !mayUpload || !file) return
    const issue = validateFileSelection(file)
    if (issue) return setValidation(t(issue))
    setValidation("")
    setFailure(null)
    pending.current = true
    setBusy(true)
    try {
      await addAgendaAttachment(proposalId, file)
      setFile(undefined)
      onAttachmentAdded()
    } catch (error) {
      setFailure({ error })
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const position =
    official.status === "ready"
      ? official.data.findIndex(({ id }) => id === item.id) + 1
      : 0
  const date = (value: string) =>
    new Intl.DateTimeFormat(lang, {
      dateStyle: "medium",
      timeZone: "Africa/Algiers",
    }).format(new Date(value))

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="space-y-2">
          <Badge
            variant={item.status === "REJECTED" ? "destructive" : "secondary"}
            className="w-fit"
          >
            {t(agendaStatusLabels[item.status])}
          </Badge>
          <DialogTitle className="break-words">{item.title}</DialogTitle>
          <DialogDescription>
            {meetingTitle ?? t("Ordre du jour")}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-4 border-b pb-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t("Auteur")}</dt>
            <dd className="break-words">{item.author.fullName}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("Proposé le")}</dt>
            <dd>{date(item.createdAt)}</dd>
          </div>
          {position > 0 && (
            <div>
              <dt className="text-muted-foreground">{t("Position")}</dt>
              <dd>{t("Point n° {number}", { number: position })}</dd>
            </div>
          )}
          {item.reviewer && (
            <div>
              <dt className="text-muted-foreground">{t("Examiné par")}</dt>
              <dd className="break-words">
                {item.reviewer.fullName}
                {item.reviewedAt && ` · ${date(item.reviewedAt)}`}
              </dd>
            </div>
          )}
        </dl>
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("Description")}</h3>
          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
            {item.description || t("Aucune description renseignée.")}
          </p>
        </section>
        {item.reviewNote && (
          <section className="space-y-2 rounded-lg bg-muted/50 p-4">
            <h3 className="text-sm font-semibold">{t("Motif du rejet")}</h3>
            <p className="whitespace-pre-wrap break-words text-sm">
              {item.reviewNote}
            </p>
          </section>
        )}
        <section className="space-y-2 border-t pt-4 text-sm">
          <h3 className="font-semibold">
            {t("Pièces jointes")} ({item.attachments.length})
          </h3>
          {!item.attachments.length ? (
            <p className="text-muted-foreground">{t("Aucune pièce jointe.")}</p>
          ) : (
            item.attachments.map((file) => (
              <div
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <p className="flex min-w-0 items-center gap-2 break-all">
                  <FileText className="size-4 shrink-0" />
                  {file.originalName}
                </p>
                <FileDownload id={file.id} name={file.originalName} />
              </div>
            ))
          )}
          {meeting.status === "error" && (
            <ApiFeedback error={meeting.error} retry={meeting.retry} />
          )}
          {mayUpload && item.attachments.length < 5 && (
            <div className="space-y-2 pt-2">
              <Label htmlFor="agenda-attachment">
                {t("Ajouter une pièce jointe")}
              </Label>
              <Input
                id="agenda-attachment"
                type="file"
                accept={fileAccept}
                disabled={busy}
                onChange={(event) => {
                  setFile(event.target.files?.[0])
                  setValidation("")
                  setFailure(null)
                }}
              />
              <Button
                type="button"
                size="sm"
                onClick={upload}
                disabled={busy || !file}
              >
                {t("Déposer le fichier")}
              </Button>
            </div>
          )}
          {mayUpload && item.attachments.length >= 5 && (
            <p className="text-muted-foreground">
              {t("Limite de cinq pièces jointes atteinte.")}
            </p>
          )}
          {validation && (
            <p role="alert" className="text-destructive">
              {validation}
            </p>
          )}
          {failure && <ApiFeedback error={failure.error} />}
        </section>
      </DialogContent>
    </Dialog>
  )
}
