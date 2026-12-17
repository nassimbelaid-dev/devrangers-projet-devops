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

export type { CreateDocumentInput, UpdateDocumentInput }
export type DocumentSummary = ReturnType<typeof toDocumentDto> & {
  latestVersionNumber: number | null
}
export type DocumentDetail = NonNullable<
  Awaited<ReturnType<typeof findVisibleDocument>>
>
type Version = ReturnType<typeof toVersionDto>
type Identifier = { id: string }

const path = (id: string) => `/documents/${encodeURIComponent(id)}` as const

export function listDocuments(
  query: Partial<ListDocumentsQuery> = {},
  signal?: AbortSignal
) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return apiPageRequest<DocumentSummary>(
    params.size ? `/documents?${params}` : "/documents",
    { signal }
  )
}

export async function listAllDocuments(
  signal: AbortSignal,
  status?: ListDocumentsQuery["status"]
) {
  const documents = new Map<string, DocumentSummary>()
  for (let page = 1; ; page++) {
    const result = await listDocuments({ status, page, pageSize: 100 }, signal)
    for (const document of result.data) documents.set(document.id, document)
    if (page * result.page.size >= result.page.total)
      return [...documents.values()]
  }
}

export const getDocument = (id: string, signal?: AbortSignal) =>
  apiRequest<DocumentDetail>(path(id), { signal })

export function createDocument(
  input: CreateDocumentInput,
  file?: File,
  note?: string
) {
  if (!file)
    return apiRequest<Identifier>("/documents", { method: "POST", json: input })
  const form = new FormData()
  for (const [key, value] of Object.entries(input)) {
    if (value != null) form.set(key, value)
  }
  if (note !== undefined) form.set("note", note)
  form.set("file", file)
  return apiRequest<Identifier>("/documents", { method: "POST", form })
}

export const updateDocument = (id: string, json: UpdateDocumentInput) =>
  apiRequest<Identifier>(path(id), { method: "PATCH", json })

export const approveDocument = (id: string) =>
  apiRequest<Identifier>(`${path(id)}/approve`, { method: "POST" })

export function addDocumentVersion(id: string, file: File, note: string) {
  const form = new FormData()
  form.set("file", file)
  if (note) form.set("note", note)
  return apiRequest<Version | Identifier>(`${path(id)}/versions`, {
    method: "POST",
    form,
  })
}
