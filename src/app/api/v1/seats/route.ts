import { protectedHandler } from "@backend/http/handler"

import {
  createSeatSchema,
  seatsAsOfQuerySchema,
} from "@backend/modules/committee/committee.dto"
import {
  createSeat,
  listSeats,
} from "@backend/modules/committee/committee.service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/v1/seats — Liste des sièges (+ occupation à une date). */
const handleGET = protectedHandler({}, async ({ actor, request }) => {
  const url = new URL(request.url)
  const raw = Object.fromEntries(url.searchParams.entries())
  const query = seatsAsOfQuerySchema.parse(raw)

  const seats = await listSeats(actor, query.asOf)
  return { data: seats }
})

/** POST /api/v1/seats — Création d'un siège (ADMIN). */
const handlePOST = protectedHandler(
  { body: createSeatSchema, capability: "accounts.administer" },
  async ({ actor, body }) => {
    const seat = await createSeat(actor, body)
    return { status: 201, data: seat }
  }
)

export function GET(request: Request) {
  return handleGET(request)
}

export function POST(request: Request) {
  return handlePOST(request)
}
