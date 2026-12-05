"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { FormEvent, ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { CommitteeError } from "./committee-display"

export function CommitteeDialog({
  title,
  description,
  submitLabel,
  destructive,
  onClose,
  onSubmit,
  children,
}: {
  title: string
  description: string
  submitLabel: string
  destructive?: boolean
  onClose: () => void
  onSubmit: () => Promise<void>
  children?: ReactNode
}) {
  const t = useUiText()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<{ value: unknown } | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await onSubmit()
      onClose()
    } catch (error) {
      setError({ value: error })
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" aria-busy={pending}>
          {children && (
            <fieldset className="space-y-4" disabled={pending}>
              {children}
            </fieldset>
          )}
          {error && <CommitteeError error={error.value} />}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              {t("Annuler")}
            </Button>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
              disabled={pending}
            >
              {pending ? t("Opération en cours…") : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
