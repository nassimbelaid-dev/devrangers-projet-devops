import { protectedHandler } from "@backend/http/handler"

import {
  DOCUMENT_MAX_JSON_BYTES,
  documentIdSchema,
  updateDocumentSchema,
} from "@backend/modules/documents/documents.dto"
import {
  getDocument,
  updateDocument,
} from "@backend/modules/documents/documents.service"

export const runtime = "nodejs"

const handleGET = protectedHandler({}, async ({ actor, params }) => ({
  data: await getDocument(actor, documentIdSchema.parse(params.id)),
}))

const handlePATCH = protectedHandler(
  {
    capability: "documents.manage",
    body: updateDocumentSchema,
    maxBodyBytes: DOCUMENT_MAX_JSON_BYTES,
  },
  async ({ actor, params, body }) => ({
    data: await updateDocument(actor, documentIdSchema.parse(params.id), body),
  })
)

type RouteContext = { params: Promise<{ id: string }> }

export function GET(request: Request, context: RouteContext) {
  return handleGET(request, context)
}

export function PATCH(request: Request, context: RouteContext) {
  return handlePATCH(request, context)
}
