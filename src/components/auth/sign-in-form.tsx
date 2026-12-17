"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import { Landmark, LogIn, ShieldCheck } from "lucide-react"

import styles from "./sign-in-form.module.css"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { FormEvent } from "react"

import { signIn } from "@/lib/api/auth"
import { ApiError } from "@/lib/api/client"
import { signInDestination } from "@/lib/auth/redirect"
import { clearLegacyAuth } from "@/lib/demo-account-store"

import { Button } from "@/components/ui/button"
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
    <main className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.illustration} aria-hidden="true" />
        <section className="grid min-w-0 content-center px-6 py-9 sm:p-12 lg:px-16 lg:py-14">
          <div className="mx-auto w-full max-w-sm">
            <header>
              <p className="mb-8 flex items-center gap-3 text-sm font-bold">
                <span className={styles.emblem}>
                  <Landmark className="size-5" aria-hidden="true" />
                </span>
                {dictionary.navigation.comitéScientifique}
              </p>
              <h1 className={styles.title}>{dictionary.auth.signIn}</h1>
              <p className={styles.description}>
                {t("Connectez-vous avec votre compte du comité.")}
              </p>
            </header>
            <form
              method="post"
              onSubmit={submit}
              aria-busy={pending}
              className="mt-8 space-y-5"
            >
              <div className="grid gap-2">
                <Label htmlFor="email">{dictionary.auth.email}</Label>
                <Input
                  className={styles.input}
                  id="email"
                  type="email"
                  name="email"
                  dir="ltr"
                  disabled={pending}
                  maxLength={254}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">{dictionary.auth.password}</Label>
                <Input
                  className={styles.input}
                  id="password"
                  type="password"
                  name="password"
                  disabled={pending}
                  required
                  autoComplete="current-password"
                />
              </div>
              {expired && !error && (
                <p role="status" className={styles.notice}>
                  {t("Votre session a pris fin. Reconnectez-vous.")}
                </p>
              )}
              {error && (
                <p role="alert" className={styles.error}>
                  {error}
                </p>
              )}
              <Button
                type="submit"
                className={styles.submit}
                disabled={pending}
              >
                <LogIn className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                {pending ? t("Connexion en cours…") : dictionary.auth.submit}
              </Button>
            </form>
            <p className={styles.footer}>
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              {t("Session sécurisée")}
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}
