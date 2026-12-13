import type {
  AgendaProposalDto,
  CreateAgendaProposalInput,
  ReviewAgendaProposalInput,
  UpdateAgendaProposalInput,
} from "@backend/modules/agenda/agenda.dto"

import { apiPageRequest, apiRequest } from "./client"

export type {
  AgendaProposalDto,
  ReviewAgendaProposalInput,
} from "@backend/modules/agenda/agenda.dto"

const agendaPath = (id: string) =>
  `/meetings/${encodeURIComponent(id)}/agenda` as const
const proposalPath = (id: string) =>
  `/agenda-proposals/${encodeURIComponent(id)}` as const

export function listMeetingProposals(
  meetingId: string,
  page: number,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({ meetingId, page: String(page) })
  return apiPageRequest<AgendaProposalDto>(`/agenda-proposals?${params}`, {
    signal,
  })
}

export const getOfficialMeetingAgenda = (
  meetingId: string,
  signal?: AbortSignal
) => apiRequest<AgendaProposalDto[]>(agendaPath(meetingId), { signal })

export const createMeetingProposal = (
  meetingId: string,
  json: CreateAgendaProposalInput
) =>
  apiRequest<AgendaProposalDto>(`${agendaPath(meetingId)}-proposals`, {
    method: "POST",
    json,
  })

export const editMeetingProposal = (
  id: string,
  json: UpdateAgendaProposalInput
) => apiRequest<AgendaProposalDto>(proposalPath(id), { method: "PATCH", json })

export const withdrawMeetingProposal = (id: string) =>
  apiRequest<void>(proposalPath(id), { method: "DELETE" })

export const reviewMeetingProposal = (
  id: string,
  json: ReviewAgendaProposalInput
) =>
  apiRequest<AgendaProposalDto>(`${proposalPath(id)}/review`, {
    method: "POST",
    json,
  })

export const reorderMeetingAgenda = (
  meetingId: string,
  proposalIds: string[]
) =>
  apiRequest<AgendaProposalDto[]>(`${agendaPath(meetingId)}/order`, {
    method: "PUT",
    json: { proposalIds },
  })
