import { createHash, randomUUID } from "node:crypto"
import { constants } from "node:fs"
import { lstat, mkdir, open, realpath, rename, rm } from "node:fs/promises"
import { isAbsolute, join, relative, resolve, sep } from "node:path"
import { Readable } from "node:stream"

import type { FileHandle } from "node:fs/promises"

import { getEnv } from "../../config/env"
import { AppError } from "../../shared/errors"
import { validateUpload } from "./file-formats"

const STORAGE_KEY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function storageUnavailable() {
  return new AppError(
    503,
    "FILE_STORAGE_UNAVAILABLE",
    "Le stockage privé est temporairement indisponible."
  )
}

function logStorageFailure(
  operation: "stage" | "promote" | "read",
  error: unknown
) {
  const code =
    error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined
  console.error(
    JSON.stringify({ event: "file_storage_failure", operation, code })
  )
}

function isWithin(path: string, parent: string) {
  const segment = relative(parent, path)
  return (
    segment === "" ||
    (!isAbsolute(segment) &&
      segment !== ".." &&
      !segment.startsWith(`..${sep}`))
  )
}

async function storageDirectory(create: boolean) {
  const configured = resolve(getEnv().fileStorageDir)
  const publicDirectory = resolve("public")
  if (isWithin(configured, publicDirectory)) throw storageUnavailable()
  const publicRealPath = await realpath(publicDirectory).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return publicDirectory
      throw error
    }
  )
  if (create) await mkdir(configured, { recursive: true, mode: 0o700 })
  const directory = await realpath(configured)
  if (
    isWithin(directory, publicRealPath) ||
    isWithin(directory, publicDirectory)
  ) {
    throw storageUnavailable()
  }
  return directory
}

export type StagedUpload = Awaited<ReturnType<typeof stageUpload>>

export async function stageUpload(file: File) {
  const { bytes, originalName, mimeType } = await validateUpload(file)
  const storageKey = randomUUID()
  const metadata = {
    id: randomUUID(),
    storageKey,
    originalName,
    mimeType,
    sizeBytes: bytes.length,
    checksum: createHash("sha256").update(bytes).digest("hex"),
  }

  let directory: string
  let temporary: string
  try {
    directory = await storageDirectory(true)
    temporary = join(directory, `.upload-${storageKey}`)
    const handle = await open(temporary, "wx", 0o600)
    try {
      await handle.writeFile(bytes)
      await handle.sync()
    } catch (error) {
      await handle.close().catch(() => undefined)
      await rm(temporary, { force: true }).catch(() => undefined)
      throw error
    }
    await handle.close()
  } catch (error) {
    logStorageFailure("stage", error)
    throw storageUnavailable()
  }

  const destination = join(directory, storageKey)
  let promoted = false
  return {
    metadata,
    async promote() {
      if (promoted) return
      try {
        // La clé est allouée côté serveur et réutilisée uniquement par cette opération.
        const existing = await lstat(destination).catch(
          (error: NodeJS.ErrnoException) => {
            if (error.code === "ENOENT") return null
            throw error
          }
        )
        if (existing) throw storageUnavailable()
        await rename(temporary, destination)
        promoted = true
        if (process.platform !== "win32") {
          const parent = await open(directory, "r")
          try {
            await parent.sync()
          } finally {
            await parent.close()
          }
        }
      } catch (error) {
        logStorageFailure("promote", error)
        throw storageUnavailable()
      }
    },
    wasPromoted: () => promoted,
    discardTemporary: () => rm(temporary, { force: true }),
    discardUnreferencedBinary: () => rm(destination, { force: true }),
  }
}

export async function openPrivateFile(storageKey: string, sizeBytes: number) {
  if (!STORAGE_KEY.test(storageKey)) throw storageUnavailable()
  let handle: FileHandle | undefined
  try {
    const directory = await storageDirectory(false)
    const path = join(directory, storageKey)
    if (!(await lstat(path)).isFile()) throw storageUnavailable()
    handle = await open(
      path,
      constants.O_RDONLY |
        (constants.O_NOFOLLOW ?? 0) |
        (constants.O_NONBLOCK ?? 0)
    )
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size !== sizeBytes) throw storageUnavailable()
    return Readable.toWeb(handle.createReadStream(), {
      strategy: {
        highWaterMark: 64 * 1024,
        size: (chunk: Uint8Array) => chunk.byteLength,
      },
    }) as ReadableStream<Uint8Array>
  } catch (error) {
    await handle?.close().catch(() => undefined)
    logStorageFailure("read", error)
    throw storageUnavailable()
  }
}
