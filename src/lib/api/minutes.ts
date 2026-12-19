import type {
  ListMinutesQuery,
  MinutesDetailDto,
  MinutesSummaryDto,
  UpdateMinutesInput,
} from "@backend/modules/minutes/minutes.dto"

import { apiPageRequest, apiRequest } from "./client"

export type { MinutesDetailDto, MinutesSummaryDto, UpdateMinutesInput }

const path = (id: string) => `/minutes/${encodeURIComponent(id)}` as const

export function listMinutes(
  query: Partial<ListMinutesQuery>,
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  return apiPageRequest<MinutesSummaryDto>(
    params.size ? `/minutes?${params}` : "/minutes",
    { signal }
  )
}

export const getMinutes = (id: string, signal?: AbortSignal) =>
  apiRequest<MinutesDetailDto>(path(id), { signal })

export const createMinutes = (meetingId: string) =>
  apiRequest<MinutesDetailDto>(
    `/meetings/${encodeURIComponent(meetingId)}/minutes`,
    { method: "POST", json: {} }
  )

export const updateMinutes = (id: string, json: UpdateMinutesInput) =>
  apiRequest<MinutesDetailDto>(path(id), { method: "PATCH", json })

export const submitMinutes = (id: string) =>
  apiRequest<MinutesDetailDto>(`${path(id)}/submit`, { method: "POST" })

export const returnMinutes = (id: string, correctionNote: string) =>
  apiRequest<MinutesDetailDto>(`${path(id)}/return`, {
    method: "POST",
    json: { correctionNote },
  })

export const signMinutes = (id: string, expectedVersion: number) =>
  apiRequest<MinutesDetailDto>(`${path(id)}/sign`, {
    method: "POST",
    json: { expectedVersion },
  })

export const archiveMinutes = (id: string) =>
  apiRequest<MinutesDetailDto>(`${path(id)}/archive`, { method: "POST" })
