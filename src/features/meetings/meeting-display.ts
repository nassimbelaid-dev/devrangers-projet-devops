import type { MeetingSummaryDto } from "@/lib/api/meetings"

export const statusLabels = {
  PLANNED: "Planifiée",
  IN_PROGRESS: "En cours",
  CLOSED: "Clôturée",
  MINUTES_SIGNED: "PV signé",
  CANCELLED: "Annulée",
} satisfies Record<MeetingSummaryDto["status"], string>

export const agendaStatusLabels = {
  PROPOSED: "Proposé",
  APPROVED: "Validé",
  REJECTED: "Rejeté",
} as const

export function civilDate(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`))
}
