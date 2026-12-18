"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"

import type { ReactNode } from "react"

import { getNotificationSummary } from "@/lib/api/notifications"

import { useApiQuery } from "@/hooks/use-api-query"

type NotificationContextValue = {
  summary: ReturnType<
    typeof useApiQuery<Awaited<ReturnType<typeof getNotificationSummary>>>
  >
  revision: number
  pending: boolean
  mutationError: unknown
  refresh: () => void
  mutate: (operation: () => Promise<unknown>) => Promise<boolean>
}

const NotificationContext = createContext<NotificationContextValue | null>(null)

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState(false)
  const [mutationError, setMutationError] = useState<unknown>(null)
  const writing = useRef(false)
  const summary = useApiQuery(getNotificationSummary, revision, true)
  const refresh = useCallback(() => setRevision((current) => current + 1), [])

  useEffect(() => {
    function refreshVisible() {
      if (document.visibilityState === "visible") refresh()
    }
    const timer = window.setInterval(refreshVisible, 30_000)
    window.addEventListener("focus", refreshVisible)
    document.addEventListener("visibilitychange", refreshVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", refreshVisible)
      document.removeEventListener("visibilitychange", refreshVisible)
    }
  }, [refresh])

  async function mutate(operation: () => Promise<unknown>) {
    if (writing.current) return false
    writing.current = true
    setPending(true)
    setMutationError(null)
    try {
      await operation()
      refresh()
      return true
    } catch (error) {
      setMutationError(error)
      return false
    } finally {
      writing.current = false
      setPending(false)
    }
  }

  return (
    <NotificationContext.Provider
      value={{ summary, revision, pending, mutationError, refresh, mutate }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) throw new Error("NotificationProvider absent")
  return context
}
