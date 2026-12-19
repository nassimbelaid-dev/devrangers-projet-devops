import { protectedHandler } from "@backend/http/handler"

import { getDashboardOverview } from "@backend/modules/dashboard/dashboard.service"

export const GET = protectedHandler({}, async ({ actor }) => {
  const data = await getDashboardOverview(actor)
  return {
    status: 200,
    data,
    headers: {
      "Cache-Control": "private, no-store",
    },
  }
})
