"use client"

import { useAuth } from "@/lib/auth/session"
import { useDemoData } from "@/lib/demo-store"

const now = new Date()
export const DEMO_REFERENCE_DATE = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`

export function useDashboardData() {
  const { user } = useAuth()
  const { members, decisions, notifications } = useDemoData()

  const dashboardDecisionCounts = {
    adopted: decisions.filter((decision) => decision.status === "Adoptée")
      .length,
    pending: decisions.filter((decision) => decision.status === "En attente")
      .length,
    rejected: decisions.filter((decision) => decision.status === "Rejetée")
      .length,
  }

  const dashboardDecisionTotal = decisions.length

  const dashboardActiveMembers = members.filter(
    (member) =>
      member.mandateStart <= DEMO_REFERENCE_DATE &&
      member.mandateEnd >= DEMO_REFERENCE_DATE
  ).length

  const dashboardNotifications = [...notifications]
    .filter(
      (notification) =>
        notification.recipientId === user?.id && !notification.archived
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const dashboardUnreadCount = dashboardNotifications.filter(
    (notification) => !notification.read
  ).length

  const dashboardRecentNotifications = dashboardNotifications.slice(0, 3)

  const dashboardMetrics = {
    adoptedDecisions: dashboardDecisionCounts.adopted,
    unreadNotifications: dashboardUnreadCount,
    activeMembers: dashboardActiveMembers,
  }

  return {
    dashboardDecisionCounts,
    dashboardDecisionTotal,
    dashboardActiveMembers,
    dashboardNotifications,
    dashboardUnreadCount,
    dashboardRecentNotifications,
    dashboardMetrics,
  }
}

export function frenchDate(
  isoDate: string,
  options?: Intl.DateTimeFormatOptions
) {
  const timestamp = isoDate.includes("T")
    ? new Date(isoDate)
    : new Date(`${isoDate}T12:00:00Z`)

  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
    ...options,
  }).format(timestamp)
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase()
}
