import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { NotificationProvider } from "@/features/notifications/notification-provider"

import type { LocaleType } from "@/types"
import type { ReactNode } from "react"

import { signInPath } from "@/lib/auth/redirect"
import { getPageSession } from "@/lib/auth/server"
import { getDictionary } from "@/lib/get-dictionary"

import { AuthGuard } from "@/components/auth/auth-guard"
import { SessionUnavailable } from "@/components/auth/session-feedback"
import { Layout } from "@/components/layout"

export default async function DashboardLayout(props: {
  children: ReactNode
  params: Promise<{ lang: LocaleType }>
}) {
  const params = await props.params

  const { children } = props

  const session = await getPageSession()
  if (session.unavailable) return <SessionUnavailable />
  if (!session.user) {
    const next =
      (await headers()).get("x-comite-page") ??
      "/" + params.lang + "/dashboards/analytics"
    redirect(signInPath(params.lang, next))
  }
  const dictionary = await getDictionary(params.lang)

  return (
    <AuthGuard initialUser={session.user}>
      <NotificationProvider key={session.user.id}>
        <Layout dictionary={dictionary}>{children}</Layout>
      </NotificationProvider>
    </AuthGuard>
  )
}
