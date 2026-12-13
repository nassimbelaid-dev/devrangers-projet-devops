import type { Capability } from "../api/auth"

export type DemoRole =
  | "admin"
  | "president"
  | "secretary"
  | "archivist"
  | "member"
export type AuthUser = {
  id: string
  firstName: string
  lastName: string
  email: string
  role: DemoRole
  memberId?: string
  member: { id: string; fullName: string } | null
  isActive?: boolean
  capabilities: readonly Capability[]
}

export type Permission =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "vote"
  | "archive"
  | "manageUsers"
  | "manageRoles"
  | "manageMeetings"
  | "manageMembers"
  | "managePresence"
  | "cancel"
  | "withdraw"
  | "changeVisibility"
const routeModules: Array<[string, string]> = [
  ["/dashboards", "dashboard"],
  ["/meetings", "meetings"],
  ["/members", "members"],
  ["/agenda", "agenda"],
  ["/votes", "votes"],
  ["/actions", "actions"],
  ["/documents", "documents"],
  ["/notifications", "notifications"],
  ["/profile", "profile"],
  ["/users", "users"],
  ["/audit", "audit"],
]
export function moduleForPath(pathname: string) {
  return (
    routeModules.find(
      ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )?.[1] ?? "dashboard"
  )
}

export function hasCapability(user: AuthUser | null, capability: Capability) {
  return Boolean(user?.capabilities.includes(capability))
}

const viewCapabilities: Partial<Record<string, Capability>> = {
  agenda: "agenda.readValidated",
  users: "accounts.administer",
  audit: "audit.read",
  profile: "profile.self",
  notifications: "notifications.self",
  decisions: "decisions.manage",
}

// Associe les commandes de l'interface aux capacités de /me.
const actions: Record<string, Partial<Record<Permission, Capability>>> = {
  users: {
    create: "accounts.administer",
    edit: "accounts.administer",
    manageUsers: "accounts.administer",
    manageRoles: "accounts.administer",
  },
  members: {
    create: "accounts.administer",
    edit: "accounts.administer",
    delete: "accounts.administer",
    manageMembers: "accounts.administer",
  },
  meetings: {
    create: "meetings.manage",
    edit: "meetings.manage",
    cancel: "meetings.manage",
    manageMeetings: "meetings.run",
    managePresence: "attendance.manage",
  },
  agenda: {
    create: "agenda.propose",
    edit: "agenda.propose",
    withdraw: "agenda.propose",
    approve: "agenda.review",
  },
  votes: { approve: "decisions.manage", vote: "ballots.vote" },
  decisions: { create: "decisions.manage" },
  actions: {
    create: "actions.manage",
    delete: "actions.manage",
    edit: "actions.updateOwnStatus",
  },
  documents: {
    create: "documents.manage",
    edit: "documents.manage",
    approve: "documents.manage",
    changeVisibility: "documents.manage",
    archive: "archives.archive",
  },
  minutes: {
    create: "minutes.draft",
    edit: "minutes.draft",
    approve: "minutes.review",
    archive: "archives.archive",
  },
  profile: { edit: "profile.self" },
}

export function hasPermission(
  user: AuthUser | null,
  module: string,
  permission: Permission = "view"
) {
  if (!user) return false
  const capability =
    permission === "view"
      ? viewCapabilities[module]
      : actions[module]?.[permission]
  return capability ? hasCapability(user, capability) : permission === "view"
}

const roleLabels: Record<DemoRole, string> = {
  admin: "Administrateur",
  president: "Président du comité",
  secretary: "Secrétaire",
  archivist: "Responsable des archives",
  member: "Membre du comité",
}

export const sessionRoles = {
  ADMIN: "admin",
  PRESIDENT: "president",
  SECRETARY: "secretary",
  ARCHIVIST: "archivist",
  MEMBER: "member",
} as const

export const getRoleLabel = (role: DemoRole) => roleLabels[role]
