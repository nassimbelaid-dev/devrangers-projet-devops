import type { toFileMetadataDto } from "@backend/modules/files/files.dto"

import { apiBlobRequest, apiRequest } from "./client"

type FileMetadata = ReturnType<typeof toFileMetadataDto>

export const getFileContent = (id: string, signal?: AbortSignal) =>
  apiBlobRequest(`/files/${encodeURIComponent(id)}/content`, signal)

export async function downloadStoredFile(id: string, filename: string) {
  const file = await getFileContent(id)
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function addAgendaAttachment(id: string, file: File) {
  const form = new FormData()
  form.set("file", file)
  return apiRequest<FileMetadata>(
    `/agenda-proposals/${encodeURIComponent(id)}/attachments`,
    { method: "POST", form }
  )
}
