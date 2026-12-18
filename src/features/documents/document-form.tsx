"use client"

import { useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { CreateDocumentInput, DocumentDto } from "@/lib/api/documents"
import type { MeetingSummaryDto } from "@/lib/api/meetings"
import type { FormEvent } from "react"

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"
import {
  documentTypeOptions,
  documentTypes,
  documentVisibilities,
  documentVisibilityOptions,
} from "./document-labels"

interface Props {
  initial: DocumentDto | null
  meetings: MeetingSummaryDto[]
  onClose: () => void
  onSave: (
    input: CreateDocumentInput,
    file?: File,
    note?: string
  ) => Promise<void>
}

export function DocumentForm({ initial, meetings, onClose, onSave }: Props) {
  const t = useUiText()
  const [title, setTitle] = useState(initial?.title ?? "")
  const [type, setType] = useState<DocumentDto["type"]>(
    initial?.type ?? "REPORT"
  )
  const [visibility, setVisibility] = useState<DocumentDto["visibility"]>(
    initial?.visibility ?? "COMMITTEE"
  )
  const [meetingId, setMeetingId] = useState(initial?.meetingId ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [file, setFile] = useState<File>()
  const [note, setNote] = useState("")
  const [error, setError] = useState<{ cause: unknown }>()
  const [validation, setValidation] = useState("")
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    setError(undefined)
    setValidation("")
    if (!title.trim())
      return setValidation(t("Le titre du document est obligatoire."))
    if (file && file.size > 10 * 1024 * 1024)
      return setValidation(t("Taille maximale : 10 Mo."))

    pending.current = true
    setBusy(true)
    try {
      await onSave(
        {
          title: title.trim(),
          type,
          visibility,
          meetingId: meetingId || null,
          description: description.trim(),
        },
        file,
        note.trim()
      )
      onClose()
    } catch (cause) {
      setError({ cause })
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t(initial ? "Modifier le document" : "Ajouter un document")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Renseignez les informations du document et son périmètre d’accès."
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => void submit(event)}
          className="space-y-6 pt-2"
          aria-busy={busy}
        >
          <fieldset disabled={busy} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="document-title">{t("Titre *")}</Label>
              <Input
                id="document-title"
                maxLength={150}
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setError(undefined)
                }}
                placeholder={t("Ex. Rapport de la commission pédagogique")}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="document-type">{t("Type")}</Label>
                <Select
                  value={type}
                  onValueChange={(value) =>
                    setType(value as DocumentDto["type"])
                  }
                >
                  <SelectTrigger id="document-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {documentTypeOptions.map((value) => (
                      <SelectItem value={value} key={value}>
                        {t(documentTypes[value])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="document-visibility">{t("Accès")}</Label>
                <Select
                  value={visibility}
                  onValueChange={(value) =>
                    setVisibility(value as DocumentDto["visibility"])
                  }
                >
                  <SelectTrigger id="document-visibility">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {documentVisibilityOptions.map((value) => (
                      <SelectItem value={value} key={value}>
                        {t(documentVisibilities[value])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="document-meeting">{t("Réunion")}</Label>
                <Select
                  value={meetingId || "aucune"}
                  onValueChange={(value) =>
                    setMeetingId(value === "aucune" ? "" : value)
                  }
                >
                  <SelectTrigger id="document-meeting">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aucune">{t("Non rattaché")}</SelectItem>
                    {meetings
                      .filter(
                        (meeting) =>
                          meeting.status !== "CANCELLED" ||
                          meeting.id === initial?.meetingId
                      )
                      .map((meeting) => (
                        <SelectItem key={meeting.id} value={meeting.id}>
                          {meeting.title}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="document-description">{t("Description")}</Label>
              <Textarea
                id="document-description"
                maxLength={10000}
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t("Objet ou résumé du document…")}
              />
            </div>
            {!initial && (
              <div className="space-y-2 border-t pt-5">
                <Label htmlFor="document-file">
                  {t("Fichier (facultatif)")}
                </Label>
                <Input
                  id="document-file"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                  onChange={(event) => setFile(event.target.files?.[0])}
                />
                <p className="text-xs leading-5 text-muted-foreground">
                  {t("Taille maximale du fichier : 10 Mo.")}
                </p>
                {file && (
                  <Input
                    value={note}
                    maxLength={5000}
                    onChange={(event) => setNote(event.target.value)}
                    aria-label={t("Note de version")}
                    placeholder={t("Note de version (facultative)")}
                  />
                )}
              </div>
            )}
            {initial && (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Pour remplacer le fichier, utilisez « Ajouter une version » dans la fiche du document."
                )}
              </p>
            )}
            {visibility === "ARCHIVES" && (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Cette visibilité retire le document de la bibliothèque du secrétaire."
                )}
              </p>
            )}
          </fieldset>
          {validation && (
            <p role="alert" className="text-sm text-destructive">
              {validation}
            </p>
          )}
          {error && <ApiFeedback error={error.cause} />}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={busy}
            >
              {t("Annuler")}
            </Button>
            <Button type="submit" disabled={busy}>
              {t(initial ? "Enregistrer" : "Ajouter le document")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
