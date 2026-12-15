"use client"

import { useSyncExternalStore } from "react"

import type { SessionUserDto } from "../api/auth"
import type { AuthUser } from "./permissions"

import { demoAccounts } from "../demo-accounts"
import { sessionRoles } from "./permissions"

export function toAuthUser(user: SessionUserDto): AuthUser {
  const demoMember = demoAccounts.find(
    (account) => user.member && account.seedMemberId === user.member.id
  )
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: sessionRoles[user.role],
    member: user.member,
    memberId: demoMember?.memberId,
    capabilities: user.capabilities,
  }
}

const listeners = new Set<() => void>()
const sessionCheckListeners = new Set<() => void>()
let current: AuthUser | null = null

export function requestSessionCheck() {
  sessionCheckListeners.forEach((listener) => listener())
}

export function subscribeSessionCheck(listener: () => void) {
  sessionCheckListeners.add(listener)
  return () => sessionCheckListeners.delete(listener)
}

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
