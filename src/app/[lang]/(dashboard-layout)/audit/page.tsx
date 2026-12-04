import { AuditClient } from "@/features/audit/audit-client"

import { getPageSession } from "@/lib/auth/server"

export default async function AuditPage() {
  const { user } = await getPageSession()
  if (!user?.capabilities.includes("audit.read")) return null
  return <AuditClient />
}
