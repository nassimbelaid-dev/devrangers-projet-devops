import type { DashboardOverviewDto } from "@backend/modules/dashboard/dashboard.dto"

import { apiRequest } from "./client"

export type { DashboardOverviewDto }

export function getDashboardOverview(signal?: AbortSignal) {
  return apiRequest<DashboardOverviewDto>("/dashboard/overview", { signal })
}
