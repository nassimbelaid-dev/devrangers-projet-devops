import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { getAuditFilters } from "@backend/modules/audit/audit.service"

const readFilters = protectedHandler(
  { capability: "audit.read" },
  async ({ actor, request }) => {
    if (new URL(request.url).searchParams.size) {
      throw Errors.validation("Cette route n’accepte aucun paramètre.")
    }
    return { data: await getAuditFilters(actor) }
  }
)

export function GET(request: Request) {
  return readFilters(request)
}
