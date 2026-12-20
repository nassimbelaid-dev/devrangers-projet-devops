import type {
  CreateMeetingInput,
  ListMeetingsQuery,
  MeetingDetailDto,
  MeetingNoticeDto,
  MeetingSummaryDto,
  ReplaceParticipantsInput,
  UpdateAttendanceInput,
  UpdateMeetingInput,
} from "@backend/modules/meetings/meetings.dto"

import { apiPageRequest, apiRequest } from "./client"

export type {
  CreateMeetingInput,
  ListMeetingsQuery,
  MeetingDetailDto,
  MeetingSummaryDto,
  MeetingParticipantDto,
  UpdateAttendanceInput,
} from "@backend/modules/meetings/meetings.dto"

const path = (id: string) => `/meetings/${encodeURIComponent(id)}` as const

export function listMeetings(
  query: Partial<ListMeetingsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  const search = params.toString()
  return apiPageRequest<MeetingSummaryDto>(
    search ? `/meetings?${search}` : "/meetings",
    { signal }
  )
}

export async function listCalendarMeetings(
  query: Omit<Partial<ListMeetingsQuery>, "page" | "pageSize">,
  signal?: AbortSignal
) {
  const first = await listMeetings({ ...query, page: 1, pageSize: 100 }, signal)
  const result = [...first.data]
  for (
    let page = 2;
    page <= Math.ceil(first.page.total / first.page.size);
    page++
  ) {
    const next = await listMeetings(
      { ...query, page, pageSize: first.page.size },
      signal
    )
    result.push(...next.data)
  }
  return result
}

export const getMeeting = (id: string, signal?: AbortSignal) =>
  apiRequest<MeetingDetailDto>(path(id), { signal })

export const createMeeting = (json: CreateMeetingInput) =>
  apiRequest<MeetingDetailDto>("/meetings", { method: "POST", json })

export const updateMeeting = (id: string, json: UpdateMeetingInput) =>
  apiRequest<MeetingDetailDto>(path(id), { method: "PATCH", json })

export const replaceMeetingParticipants = (
  id: string,
  json: ReplaceParticipantsInput
) =>
  apiRequest<MeetingDetailDto>(`${path(id)}/participants`, {
    method: "PUT",
    json,
  })

export const updateMeetingAttendance = (
  id: string,
  json: UpdateAttendanceInput
) =>
  apiRequest<MeetingDetailDto>(`${path(id)}/attendance`, {
    method: "PATCH",
    json,
  })

export const runMeetingCommand = (
  id: string,
  command: "invitations" | "reminders" | "start" | "close" | "cancel"
) => apiRequest<MeetingDetailDto>(`${path(id)}/${command}`, { method: "POST" })

export const listMeetingNotices = (page: number, signal?: AbortSignal) =>
  apiPageRequest<MeetingNoticeDto>(`/meetings/inbox?page=${page}`, { signal })
