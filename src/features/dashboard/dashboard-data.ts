import { listMembers } from "@/lib/api/committee"
import { listDecisionNotices } from "@/lib/api/decisions"
import { listAgendaNotices } from "@/lib/api/meeting-agenda"
import { listMeetingNotices } from "@/lib/api/meetings"

export async function loadDashboardMemberCount(signal: AbortSignal) {
  const response = await listMembers({ status: "active", pageSize: 1 }, signal)
  return response.page.total
}

export async function loadDashboardNotices(signal: AbortSignal) {
  const [meetings, agenda, decisions] = await Promise.all([
    listMeetingNotices(1, signal),
    listAgendaNotices(1, signal),
    listDecisionNotices(1, signal),
  ])
  return {
    total: meetings.page.total + agenda.page.total + decisions.page.total,
    recent: [
      ...meetings.data.map(
        (notice) => ({ ...notice, kind: "convocation" }) as const
      ),
      ...agenda.data.map((notice) => ({ ...notice, kind: "agenda" }) as const),
      ...decisions.data.map(
        (notice) => ({ ...notice, kind: "avis-decision" }) as const
      ),
    ]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3),
  }
}

export function frenchDate(
  isoDate: string,
  options?: Intl.DateTimeFormatOptions
) {
  const timestamp = isoDate.includes("T")
    ? new Date(isoDate)
    : new Date(`${isoDate}T12:00:00Z`)

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
    ...options,
  }).format(timestamp)
}
