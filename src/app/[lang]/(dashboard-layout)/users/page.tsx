import { UsersClient } from "@/features/users/users-client"

import { getPageSession } from "@/lib/auth/server"

export default async function UsersPage() {
  const { user } = await getPageSession()
  if (!user?.capabilities.includes("accounts.administer")) return null
  return <UsersClient />
}
