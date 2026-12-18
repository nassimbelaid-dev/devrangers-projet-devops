import { assertEmptyBody, protectedHandler } from "@backend/http/handler"

import { documentIdSchema } from "@backend/modules/documents/documents.dto"
import { approveDocument } from "@backend/modules/documents/documents.service"

export const runtime = "nodejs"

export const POST = protectedHandler(
  { capability: "documents.manage" },
  async ({ actor, params, request }) => {
    await assertEmptyBody(request, "La validation ne prend aucun corps.")
    return {
      data: await approveDocument(actor, documentIdSchema.parse(params.id)),
    }
  }
)
