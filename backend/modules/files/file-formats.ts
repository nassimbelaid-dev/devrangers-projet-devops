import { inflateRawSync } from "node:zlib"

import { Errors } from "../../shared/errors"
import { MAX_FILE_BYTES } from "./files.dto"

const MAX_XML_BYTES = MAX_FILE_BYTES
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const compoundSignature = Buffer.from([208, 207, 17, 224, 161, 177, 26, 225])
const wordDirectoryName = Buffer.from("WordDocument\0", "utf16le")

function isPdf(bytes: Buffer) {
  return (
    /^%PDF-[12]\.\d(?:\r|\n)/.test(bytes.toString("ascii", 0, 16)) &&
    /%%EOF[\x00\t\n\f\r ]*$/.test(bytes.subarray(-1024).toString("latin1"))
  )
}

function isPng(bytes: Buffer) {
  if (bytes.length < 45 || !bytes.subarray(0, 8).equals(pngSignature))
    return false
  if (
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString("ascii", 12, 16) !== "IHDR" ||
    bytes.readUInt32BE(16) === 0 ||
    bytes.readUInt32BE(20) === 0
  )
    return false

  let hasImage = false
  for (let offset = 33; offset + 12 <= bytes.length; ) {
    const size = bytes.readUInt32BE(offset)
    const end = offset + 12 + size
    if (end > bytes.length) return false
    const type = bytes.toString("ascii", offset + 4, offset + 8)
    if (type === "IDAT" && size > 0) hasImage = true
    if (type === "IEND") return size === 0 && end === bytes.length && hasImage
    offset = end
  }
  return false
}

function isJpeg(bytes: Buffer) {
  if (
    bytes.length < 10 ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    return false

  let hasFrame = false
  for (let offset = 2; offset < bytes.length - 4; ) {
    if (bytes[offset++] !== 0xff) return false
    while (bytes[offset] === 0xff) offset++
    const marker = bytes[offset++]
    if (offset + 2 > bytes.length) return false
    const size = bytes.readUInt16BE(offset)
    if (size < 2 || offset + size > bytes.length) return false
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    ) {
      if (
        size < 8 ||
        bytes.readUInt16BE(offset + 3) === 0 ||
        bytes.readUInt16BE(offset + 5) === 0
      )
        return false
      hasFrame = true
    }
    if (marker === 0xda)
      return hasFrame && size >= 6 && offset + size < bytes.length - 2
    offset += size
  }
  return false
}

function isLegacyWord(bytes: Buffer) {
  if (
    bytes.length < 1024 ||
    !bytes.subarray(0, 8).equals(compoundSignature) ||
    bytes.readUInt16LE(28) !== 0xfffe
  )
    return false
  const version = bytes.readUInt16LE(26)
  const shift = bytes.readUInt16LE(30)
  if (!(version === 3 && shift === 9) && !(version === 4 && shift === 12))
    return false
  const sectorSize = 2 ** shift
  if (bytes.length % sectorSize !== 0) return false

  // Suivre uniquement les secteurs du répertoire CFB, sans charger les flux du document.
  const fatSectors = bytes.readUInt32LE(44)
  const fatEntriesPerSector = sectorSize / 4
  const visited = new Set<number>()
  let directory = bytes.readUInt32LE(48)
  while (directory < bytes.length / sectorSize - 1 && !visited.has(directory)) {
    visited.add(directory)
    const start = (directory + 1) * sectorSize
    for (let entry = start; entry < start + sectorSize; entry += 128) {
      if (
        bytes[entry + 66] === 2 &&
        bytes.readUInt16LE(entry + 64) === wordDirectoryName.length &&
        bytes
          .subarray(entry, entry + wordDirectoryName.length)
          .equals(wordDirectoryName)
      )
        return true
    }
    const fatIndex = Math.floor(directory / fatEntriesPerSector)
    if (fatIndex >= Math.min(fatSectors, 109)) return false
    const fatSector = bytes.readUInt32LE(76 + fatIndex * 4)
    const next =
      (fatSector + 1) * sectorSize + (directory % fatEntriesPerSector) * 4
    if (next + 4 > bytes.length) return false
    directory = bytes.readUInt32LE(next)
  }
  return false
}

type ZipEntry = {
  offset: number
  compressed: number
  size: number
  method: number
}

function zipEntries(bytes: Buffer) {
  // Limiter la recherche au commentaire ZIP de longueur maximale.
  for (
    let end = bytes.length - 22;
    end >= Math.max(0, bytes.length - 65_557);
    end--
  ) {
    if (
      bytes.readUInt32LE(end) !== 0x06054b50 ||
      end + 22 + bytes.readUInt16LE(end + 20) !== bytes.length
    )
      continue
    const count = bytes.readUInt16LE(end + 10)
    const start = bytes.readUInt32LE(end + 16)
    if (
      bytes.readUInt32LE(end + 4) !== 0 ||
      bytes.readUInt16LE(end + 8) !== count ||
      start + bytes.readUInt32LE(end + 12) !== end
    )
      return null
    const entries = new Map<string, ZipEntry>()
    let offset = start
    for (let i = 0; i < count; i++) {
      if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50)
        return null
      const nameLength = bytes.readUInt16LE(offset + 28)
      const next =
        offset +
        46 +
        nameLength +
        bytes.readUInt16LE(offset + 30) +
        bytes.readUInt16LE(offset + 32)
      if (next > end) return null
      const name = bytes.toString("utf8", offset + 46, offset + 46 + nameLength)
      if (name === "[Content_Types].xml" || name === "word/document.xml") {
        if (entries.has(name) || (bytes.readUInt16LE(offset + 8) & 1) !== 0)
          return null
        entries.set(name, {
          offset: bytes.readUInt32LE(offset + 42),
          compressed: bytes.readUInt32LE(offset + 20),
          size: bytes.readUInt32LE(offset + 24),
          method: bytes.readUInt16LE(offset + 10),
        })
      }
      offset = next
    }
    return offset === end ? { entries, start } : null
  }
  return null
}

function readZipXml(
  bytes: Buffer,
  name: string,
  entry: ZipEntry | undefined,
  directory: number
) {
  if (
    !entry ||
    entry.size === 0 ||
    entry.size > MAX_XML_BYTES ||
    entry.offset + 30 > directory ||
    bytes.readUInt32LE(entry.offset) !== 0x04034b50
  )
    return ""
  const nameLength = bytes.readUInt16LE(entry.offset + 26)
  const start =
    entry.offset + 30 + nameLength + bytes.readUInt16LE(entry.offset + 28)
  const end = start + entry.compressed
  if (
    end > directory ||
    (bytes.readUInt16LE(entry.offset + 6) & 1) !== 0 ||
    bytes.readUInt16LE(entry.offset + 8) !== entry.method ||
    bytes.toString(
      "utf8",
      entry.offset + 30,
      entry.offset + 30 + nameLength
    ) !== name
  )
    return ""
  const data = bytes.subarray(start, end)
  const xml =
    entry.method === 0
      ? data
      : entry.method === 8
        ? inflateRawSync(data, { maxOutputLength: entry.size })
        : Buffer.alloc(0)
  return xml.length === entry.size
    ? new TextDecoder("utf-8", { fatal: true }).decode(xml)
    : ""
}

function isDocx(bytes: Buffer) {
  if (bytes.length < 22 || bytes.readUInt32LE(0) !== 0x04034b50) return false
  const zip = zipEntries(bytes)
  if (!zip) return false
  try {
    const contentTypes = readZipXml(
      bytes,
      "[Content_Types].xml",
      zip.entries.get("[Content_Types].xml"),
      zip.start
    )
    const document = readZipXml(
      bytes,
      "word/document.xml",
      zip.entries.get("word/document.xml"),
      zip.start
    )
    return (
      contentTypes.includes(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
      ) &&
      /<(?:[\w.-]+:)?document(?:\s|>)/.test(document) &&
      /(?:schemas\.openxmlformats\.org\/wordprocessingml\/2006\/main|purl\.oclc\.org\/ooxml\/wordprocessingml\/main)/.test(
        document
      )
    )
  } catch {
    return false
  }
}

function isText(bytes: Buffer) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i)
      if (
        (code < 32 && code !== 9 && code !== 10 && code !== 13) ||
        (code >= 127 && code <= 159)
      )
        return false
    }
    return true
  } catch {
    return false
  }
}

const formats = {
  pdf: { mime: "application/pdf", validate: isPdf },
  doc: { mime: "application/msword", validate: isLegacyWord },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    validate: isDocx,
  },
  png: { mime: "image/png", validate: isPng },
  jpg: { mime: "image/jpeg", validate: isJpeg },
  jpeg: { mime: "image/jpeg", validate: isJpeg },
  txt: { mime: "text/plain", validate: isText },
}

export async function validateUpload(file: File) {
  if (file.size > MAX_FILE_BYTES) throw Errors.payloadTooLarge()
  const originalName = file.name.normalize("NFC")
  const safeName =
    originalName.trim() === originalName &&
    Buffer.byteLength(originalName, "utf8") <= 255 &&
    !/[<>:"/\\|?*\p{Cc}\p{Cf}]/u.test(originalName) &&
    !/^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])\./i.test(originalName) &&
    !originalName.startsWith(".")
  if (!safeName || originalName.length === 0)
    throw Errors.validation("Nom de fichier impropre.")
  if (file.size === 0) throw Errors.validation("Le fichier est vide.")

  const extension = originalName.split(".").at(-1)?.toLowerCase() ?? ""
  const format =
    originalName.includes(".") && Object.hasOwn(formats, extension)
      ? formats[extension as keyof typeof formats]
      : undefined
  const declaredType = file.type.split(";")[0].trim().toLowerCase()
  const bytes = Buffer.from(await file.arrayBuffer())
  if (bytes.length > MAX_FILE_BYTES) throw Errors.payloadTooLarge()
  if (
    !format ||
    (declaredType &&
      declaredType !== "application/octet-stream" &&
      declaredType !== format.mime) ||
    !format.validate(bytes)
  ) {
    throw Errors.unsupportedMediaType(
      "Le format, le type MIME ou le contenu du fichier est incompatible."
    )
  }
  return { bytes, originalName, mimeType: format.mime }
}
