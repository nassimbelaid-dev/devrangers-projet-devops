import { listMembers } from "@/lib/api/committee"

export async function loadDashboardMemberCount(signal: AbortSignal) {
  const response = await listMembers({ status: "active", pageSize: 1 }, signal)
  return response.page.total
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
