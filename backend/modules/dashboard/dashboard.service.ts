import type { Actor } from "../auth/auth.dto"
import type { DashboardOverviewDto } from "./dashboard.dto"

import { readDb } from "../../db/transaction"
import { findDashboardOverview } from "./dashboard.repository"

/**
 * Calcule l'aperçu du tableau de bord pour l'acteur authentifié
 * dans une transaction de lecture cohérente (RepeatableRead).
 */
export async function getDashboardOverview(
  actor: Actor,
  now: Date = new Date()
): Promise<DashboardOverviewDto> {
  return readDb.$transaction((tx) => findDashboardOverview(tx, actor, now), {
    isolationLevel: "RepeatableRead",
  })
}
