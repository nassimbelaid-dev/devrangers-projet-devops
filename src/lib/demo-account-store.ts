"use client"

import type { DemoAccount } from "./demo-accounts"

import { hasPermission } from "./auth/permissions"
import { getCurrentUser } from "./auth/session"
import { demoAccounts } from "./demo-accounts"
import { logAuditChanges } from "./demo-audit"

export function demoAccountId(id: string) {
  return demoAccounts.find((account) => account.id === id)?.seedAccountId ?? id
}

function runtimeAccount(account: DemoAccount): DemoAccount {
  return { ...account, id: demoAccountId(account.id) }
}

export const simulatedAccounts = demoAccounts.map(runtimeAccount)

function withoutPassword(
  account: DemoAccount & { password?: unknown }
): DemoAccount {
  const { password: _password, ...safe } = account
  return safe
}

export function clearLegacyAuth() {
  document.cookie = "demo-auth=; Path=/; Max-Age=0; SameSite=Lax"
  try {
    localStorage.removeItem("comite-scientifique:static-auth:v2")
    const previous = localStorage.getItem(ACCOUNTS_KEY)
    if (previous && previous.includes('"password"')) {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(getDemoAccounts()))
    }
  } catch {
    // Le navigateur peut bloquer le stockage local.
  }
}

const ACCOUNTS_KEY = "comite-scientifique:accounts:v1"
export function getDemoAccounts(): DemoAccount[] {
  if (typeof window === "undefined") return simulatedAccounts
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(ACCOUNTS_KEY) ?? "null"
    )
    if (Array.isArray(stored)) {
      const valid = stored
        .filter(
          (account) =>
            account &&
            typeof account.id === "string" &&
            typeof account.email === "string" &&
            ["admin", "president", "secretary", "archivist", "member"].includes(
              account.role
            )
        )
        .map((account) => ({
          ...withoutPassword(account),
          id: demoAccountId(account.id),
          isActive: account.isActive !== false,
        }))
      const existingIds = new Set<string>(
        valid.map((account: DemoAccount) => account.id)
      )
      const migrationAccounts = demoAccounts.filter(
        (account) =>
          ["u-member-m4", "u-member-m6"].includes(account.id) &&
          !existingIds.has(demoAccountId(account.id))
      )
      return [...valid, ...migrationAccounts.map(runtimeAccount)]
    }
  } catch {
    /* Repli sur les comptes de démonstration intégrés. */
  }
  return simulatedAccounts
}
export function saveDemoAccounts(
  accounts: DemoAccount[],
  members?: Array<{ id: string; seatId: string }>
): boolean {
  if (
    typeof window === "undefined" ||
    !hasPermission(getCurrentUser(), "users", "manageUsers")
  )
    return false
  const actor = getCurrentUser()!
  const previousAccounts = getDemoAccounts()
  const activeAdmins = accounts.filter(
    (account) => account.role === "admin" && account.isActive !== false
  )
  if (!activeAdmins.length) return false
  if (
    simulatedAccounts.some(
      (builtin) => !accounts.some((account) => account.id === builtin.id)
    )
  )
    return false
  const emails = accounts.map((account) => account.email.trim().toLowerCase())
  const memberIds = accounts.flatMap((account) =>
    account.memberId ? [account.memberId] : []
  )
  if (
    new Set(emails).size !== emails.length ||
    new Set(memberIds).size !== memberIds.length ||
    accounts.some(
      (account) =>
        !account.id ||
        !account.email ||
        !["admin", "president", "secretary", "archivist", "member"].includes(
          account.role
        )
    )
  )
    return false
  if (
    members &&
    accounts.some(
      (account) =>
        account.role !== "admin" &&
        (!account.memberId ||
          !members.some(
            (member) =>
              member.id === account.memberId && member.seatId === account.seatId
          ))
    )
  )
    return false
  window.localStorage.setItem(
    ACCOUNTS_KEY,
    JSON.stringify(
      accounts.map((account) => ({
        ...withoutPassword(account),
        isActive: account.isActive !== false,
      }))
    )
  )
  logAuditChanges(actor, "Comptes", previousAccounts, accounts)
  return true
}

/** Keep the copied seat label in the account record aligned with its canonical member record. */
export function syncDemoAccountSeats(
  members: Array<{ id: string; seatId: string }>
): boolean {
  if (
    typeof window === "undefined" ||
    !hasPermission(getCurrentUser(), "members", "manageMembers")
  )
    return false
  const accounts = getDemoAccounts()
  if (
    accounts.some(
      (account) =>
        account.memberId &&
        !members.some((member) => member.id === account.memberId)
    )
  )
    return false
  const updated = accounts.map((account) => {
    const member = members.find((item) => item.id === account.memberId)
    return member && account.seatId !== member.seatId
      ? { ...account, seatId: member.seatId }
      : account
  })
  if (
    updated.every((account, index) => account.seatId === accounts[index].seatId)
  )
    return true
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(updated))
  return true
}
