import type {
  CreateMandateInput,
  CreateMemberInput,
  CreateSeatInput,
  ListMembersQuery,
  MandateDto,
  MemberDetailDto,
  MemberDto,
  Paginated,
  SeatDto,
  UpdateMandateInput,
  UpdateMemberInput,
  UpdateSeatInput,
} from "@backend/modules/committee/committee.dto"

import { apiRequest } from "./client"

export type {
  CreateMandateInput,
  CreateMemberInput,
  ListMembersQuery,
  MandateDto,
  MemberDetailDto,
  MemberDto,
  SeatDto,
  UpdateMandateInput,
  UpdateMemberInput,
} from "@backend/modules/committee/committee.dto"

type SeatIdentity = Pick<SeatDto, "id" | "label">
const memberPath = (id: string) => `/members/${encodeURIComponent(id)}` as const
const mandatesPath = (id: string) => `${memberPath(id)}/mandates` as const

export function listMembers(
  query: Partial<ListMembersQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  const search = params.toString()
  return apiRequest<Paginated<MemberDto>>(
    search ? `/members?${search}` : "/members",
    { signal }
  )
}

export const getMember = (id: string, signal?: AbortSignal) =>
  apiRequest<MemberDetailDto>(memberPath(id), { signal })

export const createMember = (json: CreateMemberInput) =>
  apiRequest<MemberDetailDto>("/members", { method: "POST", json })

export const updateMember = (id: string, json: UpdateMemberInput) =>
  apiRequest<MemberDetailDto>(memberPath(id), { method: "PATCH", json })

export const deleteMember = (id: string) =>
  apiRequest<void>(memberPath(id), { method: "DELETE" })

export const listMemberMandates = (id: string, signal?: AbortSignal) =>
  apiRequest<MandateDto[]>(mandatesPath(id), { signal })

export const createMandate = (id: string, json: CreateMandateInput) =>
  apiRequest<MandateDto>(mandatesPath(id), { method: "POST", json })

export const updateMandate = (id: string, json: UpdateMandateInput) =>
  apiRequest<MandateDto>(`/mandates/${encodeURIComponent(id)}`, {
    method: "PATCH",
    json,
  })

export const listSeats = (asOf?: string, signal?: AbortSignal) =>
  apiRequest<SeatDto[]>(
    asOf ? `/seats?${new URLSearchParams({ asOf })}` : "/seats",
    { signal }
  )

export const createSeat = (json: CreateSeatInput) =>
  apiRequest<SeatIdentity>("/seats", { method: "POST", json })

export const updateSeat = (id: string, json: UpdateSeatInput) =>
  apiRequest<SeatIdentity>(`/seats/${encodeURIComponent(id)}`, {
    method: "PATCH",
    json,
  })
