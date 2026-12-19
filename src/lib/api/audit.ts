import type {
  AuditEventDto,
  AuditFiltersDto,
  ListAuditEventsQuery,
} from "@backend/modules/audit/audit.dto"

import { apiPageRequest, apiRequest } from "./client"

export type { AuditEventDto, AuditFiltersDto }
export type AuditQuery = Partial<
  Omit<ListAuditEventsQuery, "from" | "to"> & { from: string; to: string }
>

export function listAuditEvents(query: AuditQuery, signal?: AbortSignal) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return apiPageRequest<AuditEventDto>(
    params.size ? `/audit-events?${params}` : "/audit-events",
    { signal }
  )
}

export const getAuditFilters = (signal?: AbortSignal) =>
  apiRequest<AuditFiltersDto>("/audit-events/filters", { signal })

export async function listAuditSearchCandidates(
  filters: Omit<AuditQuery, "page" | "pageSize">,
  signal: AbortSignal
) {
  const first = await listAuditEvents({ ...filters, pageSize: 100 }, signal)
  const events = new Map(first.data.map((event) => [event.id, event]))
  const pages = Math.ceil(first.page.total / first.page.size)
  for (let page = 2; page <= pages; page++) {
    const { data } = await listAuditEvents(
      { ...filters, page, pageSize: first.page.size },
      signal
    )
    for (const event of data) events.set(event.id, event)
  }
  return [...events.values()]
}
