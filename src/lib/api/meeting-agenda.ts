import type {
  AgendaAttachmentDto,
  AgendaNoticeDto,
  AgendaProposalDto,
  CreateAgendaProposalInput,
  ListAgendaProposalsQuery,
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
  { page, status, q }: Pick<ListAgendaProposalsQuery, "page" | "status" | "q">,
  signal?: AbortSignal
) {
  const params = new URLSearchParams({ meetingId, page: String(page) })
  if (status) params.set("status", status)
  if (q) params.set("q", q)
  return apiPageRequest<AgendaProposalDto>(`/agenda-proposals?${params}`, {
    signal,
  })
}

export const getMeetingProposal = (id: string, signal?: AbortSignal) =>
  apiRequest<AgendaProposalDto>(proposalPath(id), { signal })

export const listAgendaNotices = (page: number, signal?: AbortSignal) =>
  apiPageRequest<AgendaNoticeDto>(`/agenda-proposals/inbox?page=${page}`, {
    signal,
  })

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

export function addAgendaAttachment(id: string, file: File) {
  const form = new FormData()
  form.set("file", file)
  return apiRequest<AgendaAttachmentDto>(`${proposalPath(id)}/attachments`, {
    method: "POST",
    form,
  })
}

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
