import type {
  ArchiveEntryDto,
  ListArchivesQuery,
} from "@backend/modules/archives/archives.dto"

import { apiPageRequest, apiRequest } from "./client"

export type { ArchiveEntryDto, ListArchivesQuery }

export function listArchives(
  query: Partial<ListArchivesQuery>,
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  return apiPageRequest<ArchiveEntryDto>(
    params.size ? `/archives?${params}` : "/archives",
    { signal }
  )
}

export const archiveDocument = (id: string) =>
  apiRequest<unknown>(`/documents/${encodeURIComponent(id)}/archive`, {
    method: "POST",
  })

export const archiveDecision = (id: string) =>
  apiRequest<unknown>(`/decisions/${encodeURIComponent(id)}/archive`, {
    method: "POST",
  })
