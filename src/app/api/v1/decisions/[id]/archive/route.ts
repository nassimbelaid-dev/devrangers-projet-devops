import { protectedHandler } from "@backend/http/handler"

import { archiveDecision } from "@backend/modules/archives/archives.service"
import { decisionIdSchema } from "@backend/modules/deliberations/decisions.dto"

export const POST = protectedHandler(
  { capability: "archives.archive" },
  async ({ params, actor }) => {
    const decisionId = decisionIdSchema.parse(params.id)
    const data = await archiveDecision(actor, decisionId)
    return { status: 200, data }
  }
)
