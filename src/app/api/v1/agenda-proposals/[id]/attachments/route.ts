import { protectedHandler, readMultipartBody } from "@backend/http/handler"

import { addAgendaAttachment } from "@backend/modules/agenda/agenda.service"
import {
  MAX_MULTIPART_BYTES,
  fileIdSchema,
  readUploadFields,
} from "@backend/modules/files/files.dto"

export const runtime = "nodejs"

const handlePOST = protectedHandler(
  { capability: "agenda.propose" },
  async ({ request, actor, params }) => {
    const id = fileIdSchema.parse(params.id)
    const { file } = readUploadFields(
      await readMultipartBody(request, MAX_MULTIPART_BYTES)
    )
    return { status: 201, data: await addAgendaAttachment(actor, id, file) }
  }
)

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return handlePOST(request, context)
}
