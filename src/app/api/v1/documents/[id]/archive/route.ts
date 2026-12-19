import { protectedHandler } from "@backend/http/handler"
import { z } from "zod"

import { archiveDocument } from "@backend/modules/archives/archives.service"

const documentIdSchema = z.string().uuid("Identifiant UUID invalide")

export const POST = protectedHandler(
  { capability: "archives.archive" },
  async ({ params, actor }) => {
    const documentId = documentIdSchema.parse(params.id)
    const data = await archiveDocument(actor, documentId)
    return { status: 200, data }
  }
)
