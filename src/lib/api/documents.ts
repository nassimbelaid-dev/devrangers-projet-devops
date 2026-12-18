import type {
  CreateDocumentInput,
  ListDocumentsQuery,
  UpdateDocumentInput,
} from "@backend/modules/documents/documents.dto"
import type {
  findVisibleDocument,
  toDocumentDto,
  toVersionDto,
} from "@backend/modules/documents/documents.repository"

import { apiPageRequest, apiRequest } from "./client"

export type { CreateDocumentInput } from "@backend/modules/documents/documents.dto"

export type DocumentDto = ReturnType<typeof toDocumentDto>
export type DocumentListItem = DocumentDto & { latestVersion: number | null }
export type DocumentDetailsDto = NonNullable<
  Awaited<ReturnType<typeof findVisibleDocument>>
>
type VersionDto = ReturnType<typeof toVersionDto>

const path = (id: string) => `/documents/${encodeURIComponent(id)}` as const

export function listDocuments(
  query: Partial<ListDocumentsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value))
  }
  return apiPageRequest<DocumentListItem>(
    params.size ? `/documents?${params}` : "/documents",
    { signal }
  )
}

export const getDocument = (id: string, signal?: AbortSignal) =>
  apiRequest<DocumentDetailsDto>(path(id), { signal })

export function createDocument(
  input: CreateDocumentInput,
  file?: File,
  note?: string
) {
  if (!file) {
    return apiRequest<DocumentDto | Pick<DocumentDto, "id">>("/documents", {
      method: "POST",
      json: input,
    })
  }
  const form = new FormData()
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null) form.set(key, value)
  }
  if (note) form.set("note", note)
  form.set("file", file)
  return apiRequest<DocumentDetailsDto | Pick<DocumentDto, "id">>(
    "/documents",
    { method: "POST", form }
  )
}

export const updateDocument = (id: string, json: UpdateDocumentInput) =>
  apiRequest<DocumentDto | Pick<DocumentDto, "id">>(path(id), {
    method: "PATCH",
    json,
  })

export const approveDocument = (id: string) =>
  apiRequest<DocumentDto | Pick<DocumentDto, "id">>(`${path(id)}/approve`, {
    method: "POST",
  })

export function addDocumentVersion(id: string, file: File, note: string) {
  const form = new FormData()
  form.set("file", file)
  if (note) form.set("note", note)
  return apiRequest<VersionDto | Pick<VersionDto, "id">>(
    `${path(id)}/versions`,
    { method: "POST", form }
  )
}
