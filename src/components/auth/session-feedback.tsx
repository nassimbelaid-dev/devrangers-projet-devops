"use client"

import { useUiText } from "@/features/ui-text"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export function SessionUnavailable({ retry }: { retry?: () => void }) {
  const t = useUiText()
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("Session indisponible")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p role="alert" className="text-sm text-muted-foreground">
            {t(
              "La vérification de la session a échoué. Réessayez dans un instant."
            )}
          </p>
          <Button onClick={retry ?? (() => window.location.reload())}>
            {t("Réessayer")}
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
