"use client"

import { useCallback, useState } from "react"
import { useParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import arLocale from "@fullcalendar/core/locales/ar"
import enLocale from "@fullcalendar/core/locales/en-gb"
import frLocale from "@fullcalendar/core/locales/fr"
import dayGridPlugin from "@fullcalendar/daygrid"
import listPlugin from "@fullcalendar/list"
import FullCalendar from "@fullcalendar/react"
import timeGridPlugin from "@fullcalendar/timegrid"

import type { MeetingSummaryDto } from "@/lib/api/meetings"

import { listCalendarMeetings } from "@/lib/api/meetings"

import { useApiQuery } from "@/hooks/use-api-query"
import { ApiFeedback } from "@/components/auth/api-feedback"

const plugins = [dayGridPlugin, timeGridPlugin, listPlugin]
const colors = {
  CANCELLED: "#ef4444",
  CLOSED: "#64748b",
  MINUTES_SIGNED: "#64748b",
  IN_PROGRESS: "#7c3aed",
  PLANNED: "#2563eb",
}

export function MeetingCalendar({
  filter,
  q,
  revision,
  onSelectMeeting,
}: {
  filter?: MeetingSummaryDto["status"]
  q: string
  revision: number
  onSelectMeeting: (id: string) => void
}) {
  const { lang } = useParams<{ lang: string }>()
  const t = useUiText()
  const locale = lang === "ar" ? arLocale : lang === "en" ? enLocale : frLocale
  const [range, setRange] = useState<{ from: string; to: string }>()
  const load = useCallback(
    (signal: AbortSignal) =>
      range
        ? listCalendarMeetings({ ...range, status: filter, q }, signal)
        : Promise.resolve([]),
    [range, filter, q]
  )
  const result = useApiQuery(load, revision)

  return (
    <div className="overflow-x-auto p-4">
      {result.status === "error" && (
        <ApiFeedback error={result.error} retry={result.retry} />
      )}
      {result.status === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("Chargement…")}
        </p>
      )}
      {range && result.status === "ready" && result.data.length === 0 && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          {t("Aucune réunion ne correspond aux filtres.")}
        </p>
      )}
      <FullCalendar
        plugins={plugins}
        locale={locale}
        direction={lang === "ar" ? "rtl" : "ltr"}
        initialView="dayGridMonth"
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "dayGridMonth,timeGridWeek,listWeek",
        }}
        buttonText={{
          today: t("Aujourd'hui"),
          month: t("Mois"),
          week: t("Semaine"),
          list: t("Liste"),
        }}
        height="auto"
        dayMaxEvents={3}
        datesSet={({ startStr, endStr }) => {
          const from = startStr.slice(0, 10)
          const dayBeforeEnd = new Date(`${endStr.slice(0, 10)}T00:00:00Z`)
          dayBeforeEnd.setUTCDate(dayBeforeEnd.getUTCDate() - 1)
          const to = dayBeforeEnd.toISOString().slice(0, 10)
          setRange((previous) =>
            previous?.from === from && previous.to === to
              ? previous
              : { from, to }
          )
        }}
        events={
          result.status === "ready"
            ? result.data.map((meeting) => ({
                id: meeting.id,
                title: meeting.title,
                start: `${meeting.meetingDate}T${meeting.startTime}:00`,
                end: `${meeting.meetingDate}T${meeting.endTime}:00`,
                color: colors[meeting.status],
              }))
            : []
        }
        eventClick={({ event }) => onSelectMeeting(event.id)}
      />
    </div>
  )
}
