"use client"

import { useCallback, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { agendaStatusLabels } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"
import { FileText } from "lucide-react"

import type { AgendaProposalDto } from "@/lib/api/meeting-agenda"

import { addAgendaAttachment, downloadStoredFile } from "@/lib/api/files"
import { getOfficialMeetingAgenda } from "@/lib/api/meeting-agenda"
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
import { ApiFeedback } from "@/components/auth/api-feedback"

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
  const [error, setError] = useState<{ cause: unknown }>()
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const uploadMeetingId =
    item &&
    item.status !== "APPROVED" &&
    item.author.id === user?.member?.id &&
    hasCapability(user, "agenda.propose")
      ? item.meetingId
      : null
  const loadMeeting = useCallback(
    (signal: AbortSignal) =>
      uploadMeetingId
        ? getMeeting(uploadMeetingId, signal)
        : Promise.resolve(null),
    [uploadMeetingId]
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
  const canUpload =
    meeting.status === "ready" &&
    meeting.data?.status === "PLANNED" &&
    item.attachments.length < 5

  async function run(operation: () => Promise<unknown>, saved?: () => void) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError(undefined)
    try {
      await operation()
      saved?.()
    } catch (cause) {
      setError({ cause })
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
            item.attachments.map((attachment) => (
              <Button
                key={attachment.id}
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                className="flex h-auto whitespace-normal break-all text-start"
                onClick={() =>
                  void run(() =>
                    downloadStoredFile(attachment.id, attachment.originalName)
                  )
                }
              >
                <FileText className="size-4 shrink-0" />
                {attachment.originalName}
              </Button>
            ))
          )}
          {meeting.status === "error" && (
            <ApiFeedback error={meeting.error} retry={meeting.retry} />
          )}
          {canUpload && (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (!file) return
                void run(
                  () => addAgendaAttachment(item.id, file),
                  () => {
                    setFile(undefined)
                    onAttachmentAdded()
                  }
                )
              }}
            >
              <Input
                type="file"
                accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                aria-label={t("Pièce jointe")}
                disabled={busy}
                onChange={(event) => setFile(event.target.files?.[0])}
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={!file || busy}
              >
                {t("Ajouter une pièce jointe")}
              </Button>
            </form>
          )}
          {error && <ApiFeedback error={error.cause} />}
        </section>
      </DialogContent>
    </Dialog>
  )
}
