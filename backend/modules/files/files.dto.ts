import { z } from "zod"

import { Errors } from "../../shared/errors"

export const fileIdSchema = z.string().uuid().toLowerCase()
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_MULTIPART_BYTES = MAX_FILE_BYTES + 128 * 1024

export const fileMetadataSelect = {
  id: true,
  originalName: true,
  sizeBytes: true,
  mimeType: true,
  uploadedAt: true,
} as const

export function toFileMetadataDto(file: {
  id: string
  originalName: string
  sizeBytes: number
  mimeType: string
  uploadedAt: Date
}) {
  const { id, originalName, sizeBytes, mimeType, uploadedAt } = file
  return {
    id,
    originalName,
    sizeBytes,
    mimeType,
    uploadedAt: uploadedAt.toISOString(),
  }
}

export function readUploadFields(
  form: FormData,
  textFields: readonly string[] = []
) {
  const fields: Record<string, string> = {}
  const names = new Set<string>()
  let file: File | undefined
  for (const [name, value] of form) {
    if (names.has(name)) throw Errors.validation("Champ multipart répété.")
    names.add(name)
    if (name === "file" && typeof value !== "string") {
      file = value
    } else if (textFields.includes(name) && typeof value === "string") {
      fields[name] = value
    } else {
      throw Errors.validation("Champ multipart inconnu ou de type invalide.")
    }
  }
  if (!file) throw Errors.validation("Le fichier est obligatoire.")
  return { file, fields }
}
