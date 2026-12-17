"use client"

import { useCallback, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { civilDate, statusLabels } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"

import type { MeetingSummaryDto } from "@/lib/api/meetings"

import { getMeetingProposal } from "@/lib/api/meeting-agenda"
import { listMeetings } from "@/lib/api/meetings"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { AgendaDetails } from "./agenda-details"
import { MeetingAgenda } from "./meeting-agenda"

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function AgendaClient() {
  const { user } = useAuth()
  return user && <AgendaWorkspace key={user.id} />
}

function AgendaWorkspace() {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const params = useSearchParams()
  const meetingId = params.get("meeting")
  const proposalId = params.get("proposal")
  const validMeeting = !meetingId || uuid.test(meetingId)
  const validProposal = !proposalId || uuid.test(proposalId)
  const [meetingPage, setMeetingPage] = useState(1)
  const [attachmentRevision, setAttachmentRevision] = useState(0)
  const loadMeetings = useCallback(
    (signal: AbortSignal) => listMeetings({ page: meetingPage }, signal),
    [meetingPage]
  )
  const loadProposal = useCallback(
    (signal: AbortSignal) =>
      proposalId && validProposal
        ? getMeetingProposal(proposalId, signal)
        : Promise.resolve(null),
    [proposalId, validProposal]
  )
  const meetings = useApiQuery(loadMeetings)
  const proposal = useApiQuery(loadProposal, attachmentRevision)
  const openedProposal = proposal.status === "ready" ? proposal.data : null
  const rows = meetings.status === "ready" ? meetings.data.data : []
  const defaultMeeting =
    rows.find(({ status }) => status === "PLANNED") ?? rows[0]
  const activeId =
    meetingId ??
    openedProposal?.meetingId ??
    (proposalId ? null : defaultMeeting?.id)

  function navigate(meeting?: string | null, point?: string) {
    const url = new URL(window.location.href)
    if (meeting) url.searchParams.set("meeting", meeting)
    else url.searchParams.delete("meeting")
    if (point) url.searchParams.set("proposal", point)
    else url.searchParams.delete("proposal")
    window.history.pushState(null, "", url)
  }

  function changeMeetingPage(page: number) {
    if (!meetingId && activeId) navigate(activeId)
    setMeetingPage(page)
  }

  function picker(current?: MeetingSummaryDto) {
    const choices =
      current && !rows.some(({ id }) => id === current.id)
        ? [current, ...rows]
        : rows
    return (
      <div className="flex flex-wrap items-end gap-3 border-y py-4">
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor="agenda-meeting">{t("Réunion")}</Label>
          <Select
            value={
              validMeeting && choices.some(({ id }) => id === activeId)
                ? (activeId ?? "")
                : ""
            }
            onValueChange={(value) => navigate(value)}
            disabled={!choices.length}
          >
            <SelectTrigger id="agenda-meeting" className="w-full sm:max-w-xl">
              <SelectValue placeholder={t("Choisir une réunion")} />
            </SelectTrigger>
            <SelectContent>
              {choices.map((meeting) => (
                <SelectItem key={meeting.id} value={meeting.id}>
                  {meeting.title} · {civilDate(meeting.meetingDate, lang)} ·{" "}
                  {t(statusLabels[meeting.status])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {meetings.status === "ready" &&
          (meetingPage > 1 ||
            meetings.data.page.total > meetings.data.page.size) && (
            <div className="flex max-w-full flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={meetingPage <= 1}
                onClick={() => changeMeetingPage(meetingPage - 1)}
              >
                {t("Réunions précédentes")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  meetingPage * meetings.data.page.size >=
                  meetings.data.page.total
                }
                onClick={() => changeMeetingPage(meetingPage + 1)}
              >
                {t("Réunions suivantes")}
              </Button>
            </div>
          )}
      </div>
    )
  }

  const canOpenMeeting = validMeeting && Boolean(activeId)
  const wrongMeeting = openedProposal && openedProposal.meetingId !== activeId
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8 md:py-9">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {t("Ordres du jour")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "Proposez des sujets, examinez les demandes et organisez les points retenus pour chaque réunion."
          )}
        </p>
      </header>
      {meetings.status === "error" && (
        <ApiFeedback error={meetings.error} retry={meetings.retry} />
      )}
      {(!validMeeting || !validProposal || wrongMeeting) && (
        <p role="alert" className="text-sm text-destructive">
          {t("Ce lien d’ordre du jour est invalide.")}
        </p>
      )}
      {proposal.status === "error" && (
        <ApiFeedback error={proposal.error} retry={proposal.retry} />
      )}
      {proposalId && validProposal && proposal.status === "loading" && (
        <p role="status">{t("Chargement…")}</p>
      )}
      {!canOpenMeeting && picker()}
      {!activeId && meetings.status === "loading" && (
        <p role="status">{t("Chargement…")}</p>
      )}
      {!activeId && meetings.status === "ready" && !rows.length && (
        <p className="text-sm text-muted-foreground">
          {t("Aucune réunion accessible.")}
        </p>
      )}
      {canOpenMeeting && activeId && (
        <MeetingAgenda
          key={activeId}
          id={activeId}
          picker={picker}
          onOpenProposal={(id) => navigate(activeId, id)}
          attachmentRevision={attachmentRevision}
        />
      )}
      {proposalId && !wrongMeeting && (
        <AgendaDetails
          key={proposalId}
          item={openedProposal}
          meetingTitle={
            rows.find(({ id }) => id === openedProposal?.meetingId)?.title
          }
          close={() => navigate(activeId)}
          onAttachmentAdded={() => setAttachmentRevision((value) => value + 1)}
        />
      )}
      {proposalId &&
        (proposal.status === "error" || !validProposal || wrongMeeting) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => navigate(validMeeting ? activeId : null)}
          >
            {t("Fermer")}
          </Button>
        )}
    </div>
  )
}
