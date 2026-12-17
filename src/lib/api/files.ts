import { apiBlobRequest } from "./client"

export const fileAccept = ".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt"
const maxFileSize = 10 * 1024 * 1024

export function validateFileSelection(file: File) {
  if (!file.size) return "Le fichier est vide."
  if (file.size > maxFileSize) return "Taille maximale du fichier : 10 Mo."
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
  if (!fileAccept.split(",").includes(extension))
    return "Format de fichier non autorisé."
  return null
}

export const downloadStoredFile = (id: string, signal?: AbortSignal) =>
  apiBlobRequest(`/files/${encodeURIComponent(id)}/content`, signal)
