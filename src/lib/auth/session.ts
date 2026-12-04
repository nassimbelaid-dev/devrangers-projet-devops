"use client"

import { useSyncExternalStore } from "react"

import type { SessionUserDto } from "../api/auth"
import type { AuthUser } from "./permissions"

import { demoAccounts } from "../demo-accounts"

const roles = {
  ADMIN: "admin",
  PRESIDENT: "president",
  SECRETARY: "secretary",
  ARCHIVIST: "archivist",
  MEMBER: "member",
} as const

export function toAuthUser(user: SessionUserDto): AuthUser {
  const demoMember = demoAccounts.find(
    (account) => user.member && account.seedMemberId === user.member.id
  )
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: roles[user.role],
    member: user.member,
    memberId: demoMember?.memberId,
    capabilities: user.capabilities,
  }
}

const listeners = new Set<() => void>()
let current: AuthUser | null = null

export function setSessionUser(user: SessionUserDto | null) {
  current = user ? toAuthUser(user) : null
  listeners.forEach((listener) => listener())
}

export function getCurrentUser() {
  return current
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const serverSnapshot = () => null

export function useAuth() {
  const user = useSyncExternalStore(subscribe, getCurrentUser, serverSnapshot)
  return { user }
}
