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

export const GET = protectedHandler({}, async ({ actor, params }) => ({
  data: await getDocument(actor, documentIdSchema.parse(params.id)),
}))

export const PATCH = protectedHandler(
  {
    capability: "documents.manage",
    body: updateDocumentSchema,
    maxBodyBytes: DOCUMENT_MAX_JSON_BYTES,
  },
  async ({ actor, params, body }) => ({
    data: await updateDocument(actor, documentIdSchema.parse(params.id), body),
  })
)
