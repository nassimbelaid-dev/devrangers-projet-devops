"use client"

import type { DemoAccount } from "./demo-accounts"

import { demoAccounts } from "./demo-accounts"

export function demoAccountId(id: string) {
  return demoAccounts.find((account) => account.id === id)?.seedAccountId ?? id
}

// Les notifications et les workflows simulés conservent leurs destinataires seedés.
const simulatedAccounts = demoAccounts.map((account) => ({
  ...account,
  id: demoAccountId(account.id),
}))

export function getDemoAccounts(): DemoAccount[] {
  return simulatedAccounts
}

export function clearLegacyAuth() {
  document.cookie = "demo-auth=; Path=/; Max-Age=0; SameSite=Lax"
  try {
    localStorage.removeItem("comite-scientifique:static-auth:v2")
    localStorage.removeItem("comite-scientifique:accounts:v1")
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index)
      if (
        key === "devrangers:profil:v2" ||
        key?.startsWith("devrangers:profil:v2:")
      ) {
        localStorage.removeItem(key)
      }
    }
  } catch {
    // Un navigateur peut bloquer l’accès à son stockage.
  }
}
