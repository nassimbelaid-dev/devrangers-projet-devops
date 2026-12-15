import type {
  AccountDto,
  AccountsQuery,
  CreateAccountInput,
  UpdateAccountInput,
} from "@backend/modules/accounts/accounts.dto"

import { apiPageRequest, apiRequest } from "./client"

export type {
  AccountDto,
  AccountIdentity,
  CreateAccountInput,
  UpdateAccountInput,
} from "@backend/modules/accounts/accounts.dto"

const accountPath = (id: string) =>
  `/accounts/${encodeURIComponent(id)}` as const

export function listAccounts(
  query: Partial<AccountsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  if (query.page !== undefined) params.set("page", String(query.page))
  if (query.pageSize !== undefined)
    params.set("pageSize", String(query.pageSize))
  const search = params.toString()
  return apiPageRequest<AccountDto>(
    search ? `/accounts?${search}` : "/accounts",
    { signal }
  )
}

export const getAccount = (id: string, signal?: AbortSignal) =>
  apiRequest<AccountDto>(accountPath(id), { signal })

export const createAccount = (json: CreateAccountInput) =>
  apiRequest<AccountDto>("/accounts", { method: "POST", json })

export const updateAccount = (id: string, json: UpdateAccountInput) =>
  apiRequest<AccountDto>(accountPath(id), { method: "PATCH", json })

export const setAccountStatus = (id: string, isActive: boolean) =>
  apiRequest<AccountDto>(`${accountPath(id)}/status`, {
    method: "PATCH",
    json: { isActive },
  })
