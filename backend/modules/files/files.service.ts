import type { Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { StagedUpload } from "./file-storage"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { Errors } from "../../shared/errors"
import { openPrivateFile, stageUpload } from "./file-storage"
import { findVisibleFile, isStorageKeyReferenced } from "./files.repository"

export async function runWithUpload<T>(
  file: File,
  work: (tx: Tx, staged: StagedUpload) => Promise<T>
) {
  const staged = await stageUpload(file)
  const logDeferredCleanup = () =>
    console.warn(
      JSON.stringify({
        event: "file_cleanup_deferred",
        fileId: staged.metadata.id,
      })
    )
  try {
    return await runInCommitteeTransaction((tx) => work(tx, staged))
  } catch (error) {
    if (staged.wasPromoted()) {
      try {
        // Ce nouveau verrou attend la fin de toute transaction précédente, même si
        // le client a perdu la confirmation de son commit.
        await runInCommitteeTransaction(async (tx) => {
          if (!(await isStorageKeyReferenced(tx, staged.metadata.storageKey))) {
            await staged.discardUnreferencedBinary()
          }
        })
      } catch {
        logDeferredCleanup()
      }
    }
    throw error
  } finally {
    await staged.discardTemporary().catch(logDeferredCleanup)
  }
}

function attachmentDisposition(originalName: string) {
  const fallback = originalName.replace(/[^a-zA-Z0-9._ -]/g, "_")
  const utf8 = encodeURIComponent(originalName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  )
  return `attachment; filename="${fallback}"; filename*=UTF-8''${utf8}`
}

export async function downloadFile(actor: Actor, id: string) {
  const file = await findVisibleFile(readDb, actor, id)
  if (!file) throw Errors.notFound("Fichier introuvable.")

  const headers = {
    "Content-Type": file.mimeType,
    "Content-Length": String(file.sizeBytes),
    "Content-Disposition": attachmentDisposition(file.originalName),
  }
  const content = await openPrivateFile(file.storageKey, file.sizeBytes)
  return new Response(content, { headers })
}
