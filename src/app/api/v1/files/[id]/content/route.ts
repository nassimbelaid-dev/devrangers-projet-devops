import { protectedHandler } from "@backend/http/handler"

import { fileIdSchema } from "@backend/modules/files/files.dto"
import { downloadFile } from "@backend/modules/files/files.service"

export const runtime = "nodejs"

const handleGET = protectedHandler({}, async ({ actor, params }) =>
  downloadFile(actor, fileIdSchema.parse(params.id))
)

export function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handleGET(request, context)
}
