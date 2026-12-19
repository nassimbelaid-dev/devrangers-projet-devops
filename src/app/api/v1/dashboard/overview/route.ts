import { protectedHandler } from "@backend/http/handler"

import { getDashboardOverview } from "@backend/modules/dashboard/dashboard.service"

const getOverview = protectedHandler({}, async ({ actor }) => {
  const data = await getDashboardOverview(actor)
  return {
    status: 200,
    data,
    headers: {
      "Cache-Control": "private, no-store",
    },
  }
})

export function GET(request: Request) {
  return getOverview(request)
}
