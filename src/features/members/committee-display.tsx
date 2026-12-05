"use client"

import { useUiText } from "@/features/ui-text"

import type { MandateDto } from "@/lib/api/committee"

import { ApiError } from "@/lib/api/client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export const functionLabels = {
  PRESIDENT: "Président",
  SECRETARY: "Secrétaire",
  MEMBER: "Membre",
  ARCHIVIST: "Responsable archives",
  ADMIN: "Administrateur",
} satisfies Record<MandateDto["function"], string>

export const kindLabels = {
  TITULAR: "Titulaire",
  SUBSTITUTE: "Suppléant",
} satisfies Record<MandateDto["kind"], string>

export const statusLabels = {
  active: "En cours",
  upcoming: "À venir",
  ended: "Terminé",
} satisfies Record<MandateDto["status"], string>

export function StatusBadge({ status }: { status: MandateDto["status"] }) {
  const t = useUiText()
  const variants = {
    active: "default",
    upcoming: "outline",
    ended: "secondary",
  } as const
  return <Badge variant={variants[status]}>{t(statusLabels[status])}</Badge>
}

export function CommitteeError({
  error,
  retry,
}: {
  error: unknown
  retry?: () => void
}) {
  const t = useUiText()
  const apiError = error instanceof ApiError ? error : null
  const message =
    !apiError || apiError.status === 0 || apiError.status >= 500
      ? "Le service du comité est momentanément indisponible."
      : apiError.status === 401
        ? "Votre session a expiré. Reconnectez-vous pour poursuivre."
        : apiError.message

  return (
    <div
      role="alert"
      className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      <p>{t(message)}</p>
      {apiError?.info.requestId && (
        <p className="break-all text-xs">
          {t("Référence de l’erreur")} {apiError.info.requestId}
        </p>
      )}
      {retry && (
        <Button type="button" size="sm" variant="outline" onClick={retry}>
          {t("Réessayer")}
        </Button>
      )}
    </div>
  )
}

export function CommitteeLoading() {
  const t = useUiText()
  return (
    <p role="status" className="p-4 text-sm text-muted-foreground">
      {t("Chargement…")}
    </p>
  )
}
