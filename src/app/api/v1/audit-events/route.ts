import { protectedHandler } from "@backend/http/handler"
import { Errors } from "@backend/shared/errors"

import { listAuditEventsQuerySchema } from "@backend/modules/audit/audit.dto"
import { listAuditEvents } from "@backend/modules/audit/audit.service"

const handleGET = protectedHandler(
  { capability: "audit.read" },
  async ({ actor, request }) => {
    const entries = [...new URL(request.url).searchParams]
    const filters = Object.fromEntries(entries)
    if (entries.length !== Object.keys(filters).length) {
      throw Errors.validation("Un filtre ne peut être fourni qu’une fois.")
    }
    return listAuditEvents(actor, listAuditEventsQuerySchema.parse(filters))
  }
)

export function GET(request: Request) {
  return handleGET(request)
}
