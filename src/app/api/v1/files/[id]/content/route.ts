import { protectedHandler } from "@backend/http/handler"

import { fileIdSchema } from "@backend/modules/files/files.dto"
import { downloadFile } from "@backend/modules/files/files.service"

export const runtime = "nodejs"

export const GET = protectedHandler({}, async ({ actor, params }) =>
  downloadFile(actor, fileIdSchema.parse(params.id))
)
