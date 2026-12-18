import {
  protectedHandler,
  readJsonBody,
  readMultipartBody,
  requestMediaType,
} from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import {
  DOCUMENT_MAX_JSON_BYTES,
  createDocumentSchema,
  documentNoteSchema,
  listDocumentsQuerySchema,
} from "@backend/modules/documents/documents.dto"
import {
  createDocument,
  listDocuments,
} from "@backend/modules/documents/documents.service"
import {
  MAX_MULTIPART_BYTES,
  readUploadFields,
} from "@backend/modules/files/files.dto"

export const runtime = "nodejs"

const handleGET = protectedHandler({}, async ({ actor, request }) => {
  const entries = [...new URL(request.url).searchParams]
  const filters = Object.fromEntries(entries)
  if (entries.length !== Object.keys(filters).length)
    throw Errors.validation("Filtre répété.")
  return listDocuments(actor, listDocumentsQuerySchema.parse(filters))
})

const handlePOST = protectedHandler(
  { capability: "documents.manage" },
  async ({ actor, request }) => {
    if (requestMediaType(request) === "multipart/form-data") {
      const form = await readMultipartBody(request, MAX_MULTIPART_BYTES)
      const {
        file,
        fields: { note, ...metadata },
      } = readUploadFields(form, [
        "title",
        "description",
        "type",
        "visibility",
        "meetingId",
        "note",
      ])
      return {
        status: 201,
        data: await createDocument(
          actor,
          createDocumentSchema.parse(metadata),
          file,
          documentNoteSchema.parse(note ?? "")
        ),
      }
    }
    const input = createDocumentSchema.parse(
      await readJsonBody(request, DOCUMENT_MAX_JSON_BYTES)
    )
    return { status: 201, data: await createDocument(actor, input) }
  }
)

export function GET(request: Request) {
  return handleGET(request)
}

export function POST(request: Request) {
  return handlePOST(request)
}
