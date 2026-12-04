import type { AuthUser } from "@/lib/auth/permissions"
import type { CommitteeDocument } from "./types"

import { hasPermission } from "@/lib/auth/permissions"

/** Keep the document visibility policy identical for lists, archives, and details. */
export function canViewDocument(
  user: AuthUser | null,
  document: Pick<CommitteeDocument, "visibility">
): boolean {
  if (!user) return false

  const canOpenDocuments =
    hasPermission(user, "documents", "view") ||
    hasPermission(user, "documents", "create") ||
    hasPermission(user, "documents", "edit") ||
    hasPermission(user, "documents", "archive")

  if (!canOpenDocuments) return false

  if (document.visibility === "Comité") return true
  if (document.visibility === "Présidence") return user.role !== "member"

  return (
    document.visibility === "Archives" &&
    (user.role === "admin" ||
      user.role === "president" ||
      user.role === "archivist")
  )
}
