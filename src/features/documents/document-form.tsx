"use client"

import { useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { CreateDocumentInput, DocumentDetail } from "@/lib/api/documents"
import type { MeetingSummaryDto } from "@/lib/api/meetings"
import type { FormEvent } from "react"

import { fileAccept, validateFileSelection } from "@/lib/api/files"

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
import { documentTypeLabels, documentVisibilityLabels } from "./document-labels"

type Fields = Required<CreateDocumentInput>

interface Props {
  initial: DocumentDetail | null
  meetings: MeetingSummaryDto[]
  onOpenChange: (open: boolean) => void
  onSave: (document: Fields, file?: File) => Promise<void>
}

export function DocumentForm({
  initial,
  meetings,
  onOpenChange,
  onSave,
}: Props) {
  const t = useUiText()
  const [title, setTitle] = useState(initial?.title ?? "")
  const [type, setType] = useState<Fields["type"]>(initial?.type ?? "REPORT")
  const [visibility, setVisibility] = useState<Fields["visibility"]>(
    initial?.visibility ?? "COMMITTEE"
  )
  const [meetingId, setMeetingId] = useState(initial?.meetingId ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [file, setFile] = useState<File>()
  const [error, setError] = useState("")
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    if (!title.trim())
      return setError(t("Le titre du document est obligatoire."))
    const issue = file && validateFileSelection(file)
    if (issue) return setError(t(issue))
    setError("")
    setFailure(null)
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
        file
      )
      onOpenChange(false)
    } catch (error) {
      setFailure({ error })
    } finally {
      setBusy(false)
      pending.current = false
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!busy) onOpenChange(open)
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t(initial ? "Modifier le document" : "Ajouter un document")}
          </DialogTitle>
          <DialogDescription>
            {t("Classement, versions et rattachement aux réunions.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-6 pt-2">
          <div className="space-y-2">
            <Label htmlFor="document-title">{t("Titre *")}</Label>
            <Input
              id="document-title"
              maxLength={150}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                setError("")
              }}
              placeholder={t("Ex. Rapport de la commission pédagogique")}
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="document-type">{t("Type")}</Label>
              <Select
                value={type}
                onValueChange={(value) => setType(value as Fields["type"])}
              >
                <SelectTrigger id="document-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(documentTypeLabels).map(([value, label]) => (
                    <SelectItem value={value} key={value}>
                      {t(label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="document-visibility">{t("Visibilité")}</Label>
              <Select
                value={visibility}
                onValueChange={(value) =>
                  setVisibility(value as Fields["visibility"])
                }
              >
                <SelectTrigger id="document-visibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(documentVisibilityLabels).map(
                    ([value, label]) => (
                      <SelectItem value={value} key={value}>
                        {t(label)}
                      </SelectItem>
                    )
                  )}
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
              rows={3}
              maxLength={10000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t("Objet ou résumé du document…")}
            />
          </div>
          {!initial && (
            <div className="space-y-2 border-t pt-5">
              <Label htmlFor="document-file">{t("Fichier (facultatif)")}</Label>
              <Input
                id="document-file"
                type="file"
                accept={fileAccept}
                onChange={(event) => setFile(event.target.files?.[0])}
              />
              <p className="text-xs leading-5 text-muted-foreground">
                {t("Taille maximale du fichier : 10 Mo.")}
              </p>
            </div>
          )}
          {initial && (
            <p className="text-xs text-muted-foreground">
              {t(
                "Pour remplacer le fichier, utilisez « Ajouter une version » dans la fiche du document."
              )}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {failure && <ApiFeedback error={failure.error} />}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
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
