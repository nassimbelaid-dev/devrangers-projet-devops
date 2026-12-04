"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import { Landmark, LogIn, ShieldCheck } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { FormEvent } from "react"

import { signIn } from "@/lib/api/auth"
import { ApiError } from "@/lib/api/client"
import { signInDestination } from "@/lib/auth/redirect"
import { clearLegacyAuth } from "@/lib/demo-account-store"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function SignInForm({
  dictionary,
  locale,
}: {
  dictionary: DictionaryType
  locale: string
}) {
  const t = useUiText()
  const searchParams = useSearchParams()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const expired = searchParams.get("reason") === "session"
  useEffect(clearLegacyAuth, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setError("")
    setPending(true)
    try {
      await signIn({
        email: String(fields.get("email")).trim(),
        password: String(fields.get("password")),
      })
      window.location.replace(
        signInDestination(locale, searchParams.get("next"))
      )
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0
      setError(
        status === 401
          ? dictionary.auth.invalidCredentials
          : t(
              status === 429
                ? "Trop de tentatives. Réessayez plus tard."
                : status === 400 || status === 413
                  ? "Vérifiez le format et la longueur des champs."
                  : status === 403
                    ? "Cette adresse n’est pas autorisée pour la connexion."
                    : "Connexion indisponible. Réessayez dans un instant."
            )
      )
      setPending(false)
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-indigo-50 via-background to-cyan-50 p-4 dark:from-indigo-950/30 dark:to-cyan-950/20 sm:p-8">
      <div className="pointer-events-none absolute -left-24 -top-24 size-80 rounded-full bg-indigo-400/10 blur-3xl" />
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border bg-card shadow-2xl shadow-indigo-950/10 md:grid-cols-[1fr_1.1fr]">
        <section className="hidden flex-col justify-between bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-700 p-10 text-white md:flex">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-white/15 p-3">
              <Landmark className="size-6" />
            </span>
            <span className="font-semibold">
              Gestion du comité scientifique
            </span>
          </div>
          <div className="space-y-4">
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-indigo-100">
              {t("Espace du comité")}
            </p>
            <h1 className="text-4xl font-semibold leading-tight">
              Une gouvernance claire, un comité mieux organisé.
            </h1>
            <p className="max-w-sm text-indigo-100">
              {t("Connectez-vous avec votre compte du comité.")}
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm text-indigo-100">
            <ShieldCheck className="size-4" /> {t("Session sécurisée")}
          </div>
        </section>
        <section className="p-6 sm:p-10">
          <Card className="border-0 shadow-none">
            <CardHeader className="px-0 pt-2">
              <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 md:hidden">
                <Landmark className="size-5" />
              </div>
              <CardTitle className="text-2xl">
                {dictionary.auth.signIn}
              </CardTitle>
              <CardDescription>
                {t("Connectez-vous avec votre compte du comité.")}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <form
                method="post"
                onSubmit={submit}
                aria-busy={pending}
                className="space-y-5"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">{dictionary.auth.email}</Label>
                  <Input
                    id="email"
                    type="email"
                    name="email"
                    disabled={pending}
                    maxLength={254}
                    required
                    autoComplete="email"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">{dictionary.auth.password}</Label>
                  <Input
                    id="password"
                    type="password"
                    name="password"
                    disabled={pending}
                    required
                    autoComplete="current-password"
                  />
                </div>
                {expired && !error && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {t("Votre session a pris fin. Reconnectez-vous.")}
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={pending}>
                  <LogIn className="mr-2 size-4" />
                  {pending ? t("Connexion en cours…") : dictionary.auth.submit}
                </Button>
              </form>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  )
}
