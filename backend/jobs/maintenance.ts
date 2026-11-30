import { prisma } from "@/lib/prisma"

import { purgeExpiredSessions } from "../modules/auth/auth.service"

/**
 * Tâche de maintenance périodique (cron ou boucle Compose, une fois par minute).
 * Pour l'instant : purge des sessions expirées. Les rappels s'ajouteront ici.
 */
export async function runMaintenance(now = new Date()) {
  const expiredSessionsDeleted = await purgeExpiredSessions(now)
  return { ranAt: now.toISOString(), expiredSessionsDeleted }
}

async function main() {
  try {
    console.log(JSON.stringify(await runMaintenance()))
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "maintenance_failed",
        name: error instanceof Error ? error.name : "unknown",
      })
    )
    process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

// Exécution directe : `pnpm jobs:maintenance` (tsx backend/jobs/maintenance.ts).
if (process.argv[1] && /maintenance\.(ts|js)$/.test(process.argv[1]))
  void main()
