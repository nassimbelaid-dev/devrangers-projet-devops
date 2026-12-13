"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import { useUiText } from "@/features/ui-text"

import type { SessionUserDto } from "@/lib/api/auth"
import type { LocaleType } from "@/types"
import type { ReactNode } from "react"

import { getSessionUser } from "@/lib/api/auth"
import { ApiError } from "@/lib/api/client"
import { hasPermission, moduleForPath } from "@/lib/auth/permissions"
import { signInPath } from "@/lib/auth/redirect"
import {
  setSessionUser,
  subscribeSessionCheck,
  useAuth,
} from "@/lib/auth/session"
import { clearLegacyAuth } from "@/lib/demo-account-store"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { SessionUnavailable } from "./session-feedback"

export function AuthGuard({
  children,
  initialUser,
}: {
  children: ReactNode
  initialUser: SessionUserDto
}) {
  const { user } = useAuth()
  const t = useUiText()
  const pathname = usePathname()
  const params = useParams()
  const locale = params.lang as LocaleType
  const [unavailable, setUnavailable] = useState(false)
  const [ready, setReady] = useState(false)
  const check = useRef<() => void>(() => {})

  useEffect(() => {
    clearLegacyAuth()
    setSessionUser(initialUser)
    setReady(true)
    let disposed = false
    let pending = false
    let checkAgain = false
    async function verify() {
      if (disposed || pending || document.visibilityState === "hidden") return
      pending = true
      try {
        const next = await getSessionUser()
        if (disposed) return
        if (
          next.id !== initialUser.id ||
          next.role !== initialUser.role ||
          next.capabilities.join() !== initialUser.capabilities.join()
        ) {
          setSessionUser(null)
          window.location.reload()
          return
        }
        setSessionUser(next)
        setUnavailable(false)
      } catch (error) {
        if (disposed) return
        setSessionUser(null)
        if (error instanceof ApiError && error.status === 401) {
          const { pathname, search } = window.location
          window.location.replace(
            signInPath(locale, pathname + search) + "&reason=session"
          )
          return
        }
        setUnavailable(true)
      } finally {
        pending = false
        if (checkAgain) {
          checkAgain = false
          void verify()
        }
      }
    }
    const unsubscribe = subscribeSessionCheck(() => {
      if (pending) checkAgain = true
      else void verify()
    })
    check.current = verify
    window.addEventListener("focus", verify)
    window.addEventListener("pageshow", verify)
    document.addEventListener("visibilitychange", verify)
    const interval = window.setInterval(verify, 30_000)
    return () => {
      disposed = true
      check.current = () => {}
      unsubscribe()
      window.removeEventListener("focus", verify)
      window.removeEventListener("pageshow", verify)
      document.removeEventListener("visibilitychange", verify)
      window.clearInterval(interval)
    }
  }, [initialUser, locale])

  useEffect(() => {
    check.current()
  }, [pathname, initialUser])

  if (unavailable) return <SessionUnavailable retry={() => check.current()} />
  if (!ready || !user)
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        {t("Vérification de la session…")}
      </p>
    )

  const route = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "")
  if (!hasPermission(user, moduleForPath(route)))
    return (
      <main className="flex min-h-[60vh] items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>{t("Accès non autorisé")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("Votre rôle ne permet pas de consulter cette page.")}
            </p>
            <Button asChild>
              <Link href={`/${locale}/dashboards/analytics`}>
                {t("Retour au tableau de bord")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  return children
}
