import type {
  ActionDto,
  CreateActionInput,
  KanbanColumnDto,
  ListActionsQuery,
  MoveActionInput,
  UpdateActionInput,
} from "@backend/modules/actions/actions.dto"
import type { DecisionDto } from "@backend/modules/deliberations/decisions.dto"
import type { ApiPage } from "./client"

import { apiPageRequest, apiRequest } from "./client"
import { listMembers } from "./committee"

export type { ActionDto, CreateActionInput, DecisionDto, KanbanColumnDto }

const actionPath = (id: string) => `/actions/${encodeURIComponent(id)}` as const

export function listActions(
  query: Partial<ListActionsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return apiPageRequest<ActionDto>(
    params.size ? `/actions?${params}` : "/actions",
    { signal }
  )
}

async function loadAllPages<T extends { id: string }>(
  load: (page: number) => Promise<ApiPage<T>>
) {
  const items = new Map<string, T>()
  let number = 1
  let pages: number
  do {
    const { data, page } = await load(number)
    for (const item of data) items.set(item.id, item)
    pages = Math.ceil(page.total / page.size)
  } while (++number <= pages)
  return [...items.values()]
}

export const listAllActions = (signal: AbortSignal) =>
  loadAllPages((page) => listActions({ page, pageSize: 100 }, signal))

export const listActionAssignees = (signal: AbortSignal) =>
  loadAllPages((page) => listMembers({ page, pageSize: 100 }, signal))

export const listActionDecisions = (
  signal: AbortSignal,
  adoptedOnly: boolean
) =>
  loadAllPages((page) =>
    apiPageRequest<DecisionDto>(
      `/decisions?page=${page}&pageSize=100${adoptedOnly ? "&status=ADOPTED" : ""}`,
      {
        signal,
      }
    )
  )

export const getActionKanban = (signal: AbortSignal) =>
  apiRequest<{ columnLimit: number; columns: KanbanColumnDto[] }>(
    "/actions/kanban",
    { signal }
  )

export const getAction = (id: string, signal?: AbortSignal) =>
  apiRequest<ActionDto>(actionPath(id), { signal })

export const createAction = (json: CreateActionInput) =>
  apiRequest<ActionDto>("/actions", { method: "POST", json })

export const updateAction = (id: string, json: UpdateActionInput) =>
  apiRequest<ActionDto>(actionPath(id), { method: "PATCH", json })

export const updateActionStatus = (id: string, status: ActionDto["status"]) =>
  apiRequest<ActionDto>(`${actionPath(id)}/status`, {
    method: "PATCH",
    json: { status },
  })

export const moveActionCard = (id: string, json: MoveActionInput) =>
  apiRequest<ActionDto>(`${actionPath(id)}/move`, { method: "POST", json })

export const sendActionReminder = (id: string) =>
  apiRequest<void>(`${actionPath(id)}/reminders`, { method: "POST" })

export const deleteAction = (id: string) =>
  apiRequest<void>(actionPath(id), { method: "DELETE" })
