"use client"

import { useCallback } from "react"
import { useParams } from "next/navigation"
import { agendaStatusLabels } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"
import { FileText } from "lucide-react"

import type { AgendaProposalDto } from "@/lib/api/meeting-agenda"

import { getOfficialMeetingAgenda } from "@/lib/api/meeting-agenda"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export function AgendaDetails({
  item,
  meetingTitle,
  close,
}: {
  item: AgendaProposalDto | null
  meetingTitle?: string
  close: () => void
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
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
        if (!open) close()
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
            <>
              <p className="text-muted-foreground">
                {t("Le téléchargement nécessite le service de fichiers.")}
              </p>
              {item.attachments.map((file) => (
                <p key={file.id} className="flex items-center gap-2 break-all">
                  <FileText className="size-4 shrink-0" />
                  {file.originalName}
                </p>
              ))}
            </>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}
