import type {
  CreateDecisionInput,
  DecisionDto,
  DecisionNoticeDto,
  ListDecisionsQuery,
} from "@backend/modules/deliberations/decisions.dto"

import { apiPageRequest, apiRequest } from "./client"

export type {
  CreateDecisionInput,
  DecisionDto,
} from "@backend/modules/deliberations/decisions.dto"

const decisionPath = (id: string) =>
  `/decisions/${encodeURIComponent(id)}` as const

export function listDecisions(
  query: Partial<ListDecisionsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  return apiPageRequest<DecisionDto>(
    params.size ? `/decisions?${params}` : "/decisions",
    { signal }
  )
}

export const getDecision = (id: string, signal?: AbortSignal) =>
  apiRequest<DecisionDto>(decisionPath(id), { signal })

export const createDecision = (meetingId: string, json: CreateDecisionInput) =>
  apiRequest<DecisionDto>(
    `/meetings/${encodeURIComponent(meetingId)}/decisions`,
    { method: "POST", json }
  )

export const listDecisionNotices = (page: number, signal?: AbortSignal) =>
  apiPageRequest<DecisionNoticeDto>(`/decisions/inbox?page=${page}`, { signal })
