import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { documentIdSchema } from "@backend/modules/documents/documents.dto"
import { approveDocument } from "@backend/modules/documents/documents.service"

export const runtime = "nodejs"

export const POST = protectedHandler(
  { capability: "documents.manage" },
  async ({ actor, params, request }) => {
    // L'adaptateur Node de Next.js peut présenter un flux vide sans corps HTTP.
    const reader = request.body?.getReader()
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (value.byteLength > 0) {
          void reader.cancel().catch(() => undefined)
          throw Errors.validation("La validation ne prend aucun corps.")
        }
      }
    }
    return {
      data: await approveDocument(actor, documentIdSchema.parse(params.id)),
    }
  }
)
