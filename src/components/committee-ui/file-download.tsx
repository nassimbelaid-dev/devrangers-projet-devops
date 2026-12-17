"use client"

import { useEffect, useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { Download } from "lucide-react"

import { downloadStoredFile } from "@/lib/api/files"

import { Button } from "@/components/ui/button"
import { ApiFeedback } from "@/components/auth/api-feedback"

export function FileDownload({ id, name }: { id: string; name: string }) {
  const t = useUiText()
  const pending = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setFailure(null)
    try {
      const file = await downloadStoredFile(id, controller.signal)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(file)
      const link = document.createElement("a")
      link.href = url
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (error) {
      if (!controller.signal.aborted) setFailure({ error })
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <div className="min-w-0 space-y-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={download}
        disabled={busy}
        aria-label={t("Télécharger {filename}", { filename: name })}
      >
        <Download className="mr-2 size-4" />
        {t(busy ? "Chargement…" : "Télécharger")}
      </Button>
      {failure && <ApiFeedback error={failure.error} />}
    </div>
  )
}
