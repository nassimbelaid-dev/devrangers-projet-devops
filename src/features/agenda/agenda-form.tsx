"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { AgendaProposalDto } from "@/lib/api/meeting-agenda"
import type { FormEvent } from "react"

import { ApiError } from "@/lib/api/client"
import {
  createMeetingProposal,
  editMeetingProposal,
  reviewMeetingProposal,
} from "@/lib/api/meeting-agenda"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"

export type AgendaEditor =
  | { kind: "create" }
  | { kind: "edit" | "reject"; item: AgendaProposalDto }

export function AgendaForm({
  editor,
  meetingId,
  close,
  onSaved,
  onConflict,
}: {
  editor: AgendaEditor
  meetingId: string
  close: () => void
  onSaved: () => void
  onConflict: () => void
}) {
  const t = useUiText()
  const [title, setTitle] = useState(
    editor.kind === "edit" ? editor.item.title : ""
  )
  const [description, setDescription] = useState(
    editor.kind === "edit" ? editor.item.description : ""
  )
  const [reviewNote, setReviewNote] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  const [validation, setValidation] = useState("")
  const isReject = editor.kind === "reject"

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setError(undefined)
    if (isReject ? !reviewNote.trim() : !title.trim()) {
      setValidation(
        isReject
          ? "Indiquez un motif pour expliquer le rejet au membre."
          : "Le titre est obligatoire."
      )
      return
    }
    setValidation("")
    setPending(true)
    try {
      if (editor.kind === "create") {
        await createMeetingProposal(meetingId, { title, description })
      } else if (editor.kind === "edit") {
        await editMeetingProposal(editor.item.id, { title, description })
      } else {
        await reviewMeetingProposal(editor.item.id, {
          decision: "REJECTED",
          reviewNote,
        })
      }
      onSaved()
      close()
    } catch (error) {
      setError(error)
      if (error instanceof ApiError && [403, 404, 409].includes(error.status))
        onConflict()
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t(
              isReject
                ? "Rejeter la proposition"
                : editor.kind === "edit"
                  ? "Modifier"
                  : "Proposer un point"
            )}
          </DialogTitle>
          <DialogDescription>
            {editor.kind === "create" ? t("Ordre du jour") : editor.item.title}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} aria-busy={pending} className="space-y-4">
          <fieldset disabled={pending} className="min-w-0 space-y-3">
            {isReject ? (
              <div className="space-y-2">
                <Label htmlFor="agenda-rejection-note">
                  {t("Motif du rejet *")}
                </Label>
                <Textarea
                  id="agenda-rejection-note"
                  required
                  maxLength={2000}
                  value={reviewNote}
                  onChange={(event) => {
                    setReviewNote(event.target.value)
                    setValidation("")
                  }}
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="meeting-agenda-title">{t("Titre *")}</Label>
                  <Input
                    id="meeting-agenda-title"
                    required
                    maxLength={250}
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value)
                      setValidation("")
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meeting-agenda-description">
                    {t("Description")}
                  </Label>
                  <Textarea
                    id="meeting-agenda-description"
                    maxLength={10000}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "Après enregistrement, ouvrez la proposition pour ajouter une pièce jointe."
                  )}
                </p>
                {editor.kind === "edit" &&
                  editor.item.status === "REJECTED" && (
                    <p className="text-xs text-muted-foreground">
                      {t(
                        "La modification du contenu conserve le statut rejeté."
                      )}
                    </p>
                  )}
              </>
            )}
          </fieldset>
          {validation && (
            <p role="alert" className="text-sm text-destructive">
              {t(validation)}
            </p>
          )}
          {error !== undefined && <ApiFeedback error={error} />}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {t("Annuler")}
            </Button>
            <Button
              type="submit"
              disabled={pending}
              variant={isReject ? "destructive" : "default"}
            >
              {t(
                pending
                  ? "Opération en cours…"
                  : isReject
                    ? "Confirmer le rejet"
                    : "Enregistrer"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
