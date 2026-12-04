import { PrismaClient } from "@/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

if (typeof window !== "undefined") {
  throw new Error("Prisma is available only on the server.")
}

const globalPrisma = globalThis as typeof globalThis & { prisma?: PrismaClient }

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to connect to PostgreSQL.")
  }

  // Prisma transmet les dates en UTC. PostgreSQL doit interpréter les paramètres
  // de date sans suffixe de fuseau dans ce même fuseau.
  const adapter = new PrismaPg({ connectionString, options: "-c timezone=UTC" })
  return new PrismaClient({ adapter })
}

export const prisma = globalPrisma.prisma ?? createPrismaClient()

if (process.env.NODE_ENV !== "production") {
  globalPrisma.prisma = prisma
}
