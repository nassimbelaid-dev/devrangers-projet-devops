import { protectedHandler, readMultipartBody } from "@backend/http/handler"

import {
  documentIdSchema,
  documentNoteSchema,
} from "@backend/modules/documents/documents.dto"
import { addDocumentVersion } from "@backend/modules/documents/documents.service"
import {
  MAX_MULTIPART_BYTES,
  readUploadFields,
} from "@backend/modules/files/files.dto"

export const runtime = "nodejs"

const handlePOST = protectedHandler(
  { capability: "documents.manage" },
  async ({ actor, params, request }) => {
    const id = documentIdSchema.parse(params.id)
    const { file, fields } = readUploadFields(
      await readMultipartBody(request, MAX_MULTIPART_BYTES),
      ["note"]
    )
    const version = await addDocumentVersion(
      actor,
      id,
      file,
      documentNoteSchema.parse(fields.note ?? "")
    )
    return { status: 201, data: version }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
