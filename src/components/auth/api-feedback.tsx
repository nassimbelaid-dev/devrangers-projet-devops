"use client"

import { useEffect } from "react"
import { useUiText } from "@/features/ui-text"

import { ApiError } from "@/lib/api/client"
import { requestSessionCheck } from "@/lib/auth/session"

import { Button } from "@/components/ui/button"

export function ApiFeedback({
  error,
  retry,
  message: localizedMessage,
}: {
  error: unknown
  retry?: () => void
  message?: string
}) {
  const t = useUiText()
  const apiError = error instanceof ApiError ? error : null
  const expired = apiError?.status === 401
  useEffect(() => {
    if (expired) requestSessionCheck()
  }, [expired])

  const message = expired
    ? "Votre session a expiré. Reconnectez-vous pour poursuivre."
    : !apiError || apiError.status === 0 || apiError.status === 500
      ? "Le service est momentanément indisponible."
      : apiError.message
  const retryAfter = Number(apiError?.retryAfter)
  return (
    <div
      role="alert"
      className="space-y-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
    >
      <p>{localizedMessage ?? t(message)}</p>
      {retryAfter > 0 && Number.isSafeInteger(retryAfter) && (
        <p>{t("Réessayez dans {seconds} s.", { seconds: retryAfter })}</p>
      )}
      {apiError?.info.requestId && (
        <p className="break-all text-xs">
          {t("Référence de l’erreur")} {apiError.info.requestId}
        </p>
      )}
      {retry && !expired && (
        <Button type="button" size="sm" variant="outline" onClick={retry}>
          {t("Réessayer")}
        </Button>
      )}
    </div>
  )
}
