import type {
  BallotDetailDto,
  BallotSummaryDto,
  CastVoteInput,
  ListBallotsQuery,
  MyBallotVoteDto,
  OpenBallotInput,
  UpdateBallotThresholdsInput,
} from "@backend/modules/deliberations/ballots.dto"

import { apiPageRequest, apiRequest } from "./client"

export type {
  BallotDetailDto,
  BallotPresenceDto,
  BallotResultDto,
  BallotSummaryDto,
  CastVoteInput,
} from "@backend/modules/deliberations/ballots.dto"

const path = (id: string) => `/ballots/${encodeURIComponent(id)}` as const

export function listBallots(
  query: Partial<ListBallotsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  return apiPageRequest<BallotSummaryDto>(
    params.size ? `/ballots?${params}` : "/ballots",
    { signal }
  )
}

export const getBallot = (id: string, signal?: AbortSignal) =>
  apiRequest<BallotDetailDto>(path(id), { signal })

export const openBallot = (decisionId: string, json: OpenBallotInput) =>
  apiRequest<BallotDetailDto>(
    `/decisions/${encodeURIComponent(decisionId)}/ballot`,
    { method: "POST", json }
  )

export const updateBallotThresholds = (
  id: string,
  json: UpdateBallotThresholdsInput
) =>
  apiRequest<BallotDetailDto>(`${path(id)}/thresholds`, {
    method: "PATCH",
    json,
  })

export const castMyVote = (id: string, json: CastVoteInput) =>
  apiRequest<MyBallotVoteDto>(`${path(id)}/my-vote`, { method: "PUT", json })

export const retractMyVote = (id: string) =>
  apiRequest<void>(`${path(id)}/my-vote`, { method: "DELETE" })

export const closeBallot = (id: string) =>
  apiRequest<BallotDetailDto>(`${path(id)}/close`, { method: "POST" })
