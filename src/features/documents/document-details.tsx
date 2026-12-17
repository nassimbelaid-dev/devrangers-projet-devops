"use client"

import { useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { FileClock, FileText, Pencil, Plus } from "lucide-react"

import type { DocumentDetail } from "@/lib/api/documents"

import { fileAccept, validateFileSelection } from "@/lib/api/files"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { FileDownload } from "@/components/committee-ui/file-download"
import {
  documentStatusLabels,
  documentTypeLabels,
  documentVisibilityLabels,
} from "./document-labels"
import { formatDate } from "./utils"

interface Props {
  document: DocumentDetail
  meetingTitle: string
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  onApprove: () => Promise<void>
  onAddVersion: (file: File, note: string) => Promise<void>
  canManage: boolean
}

export function DocumentDetails({
  document: item,
  meetingTitle,
  onOpenChange,
  onEdit,
  onApprove,
  onAddVersion,
  canManage,
}: Props) {
  const t = useUiText()
  const [showUpload, setShowUpload] = useState(false)
  const [file, setFile] = useState<File>()
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const canEdit = canManage && item.status !== "ARCHIVED"

  async function run(operation: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setFailure(null)
    try {
      await operation()
    } catch (error) {
      setFailure({ error })
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function submitVersion() {
    if (!file) return setError(t("Sélectionnez un fichier."))
    const issue = validateFileSelection(file)
    if (issue) return setError(t(issue))
    setError("")
    void run(async () => {
      await onAddVersion(file, note.trim())
      setShowUpload(false)
      setFile(undefined)
      setNote("")
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!busy) onOpenChange(open)
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-3 pr-5">
            <span className="text-xs font-medium tracking-wide text-muted-foreground">
              {item.reference}
            </span>
            <Badge variant="secondary">
              {t(documentStatusLabels[item.status])}
            </Badge>
          </div>
          <DialogTitle className="pt-2 text-xl leading-snug">
            {item.title}
          </DialogTitle>
          <DialogDescription>
            {t("Informations et historique des versions du document.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-9 py-4">
          <div className="grid gap-5 text-sm sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("Type")}</p>
              <p>{t(documentTypeLabels[item.type])}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("Visibilité")}</p>
              <p>{t(documentVisibilityLabels[item.visibility])}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("Réunion")}</p>
              <p>{meetingTitle}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">
                {t("Dernière modification")}
              </p>
              <p>{formatDate(item.updatedAt)}</p>
            </div>
          </div>
          {item.description && (
            <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
              {item.description}
            </p>
          )}

          <section className="space-y-5 border-t pt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">
                  {t("Historique des versions")}
                </h3>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setShowUpload((value) => !value)}
                >
                  <Plus className="mr-2 size-4" />
                  {t("Ajouter une version")}
                </Button>
              )}
            </div>
            {showUpload && (
              <div className="space-y-3 rounded-lg border border-dashed p-5">
                <Label htmlFor="version-file">
                  {t("Nouveau fichier (max. 10 Mo)")}
                </Label>
                <Input
                  id="version-file"
                  type="file"
                  accept={fileAccept}
                  disabled={busy}
                  onChange={(event) => {
                    setFile(event.target.files?.[0])
                    setError("")
                  }}
                />
                <Input
                  value={note}
                  maxLength={5000}
                  disabled={busy}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={t("Note de version (facultative)")}
                  aria-label={t("Note de version")}
                />
                {error && (
                  <p className="text-sm text-destructive" role="alert">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button size="sm" onClick={submitVersion} disabled={busy}>
                    {t("Enregistrer la version")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowUpload(false)}
                    disabled={busy}
                  >
                    {t("Annuler")}
                  </Button>
                </div>
              </div>
            )}
            {item.versions.length ? (
              <div className="divide-y rounded-lg border">
                {item.versions.map((version) => (
                  <div
                    key={version.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <FileClock className="mt-1 size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 space-y-1">
                        <p className="break-words text-sm font-medium">
                          {t("Version {number} · {filename}", {
                            number: version.number,
                            filename: version.filename,
                          })}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(version.versionDate)} ·{" "}
                          {version.authorName ?? t("Auteur inconnu")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {version.note}
                        </p>
                        {version.file && (
                          <p className="text-xs text-muted-foreground">
                            {version.file.mimeType} ·{" "}
                            {t("{size} octets", {
                              size: version.file.sizeBytes,
                            })}
                          </p>
                        )}
                      </div>
                    </div>
                    {version.file ? (
                      <FileDownload
                        id={version.file.id}
                        name={version.file.originalName}
                      />
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {t("Fichier indisponible")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed p-7 text-center text-sm text-muted-foreground">
                <FileText className="mx-auto mb-3 size-6" />
                {t("Aucune version de fichier.")}
              </p>
            )}
          </section>
          {failure && <ApiFeedback error={failure.error} />}
          {canEdit && (
            <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
              {item.status === "DRAFT" && (
                <Button
                  size="sm"
                  onClick={() => void run(onApprove)}
                  disabled={busy}
                >
                  {t("Valider le document")}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={onEdit}
                disabled={busy}
              >
                <Pencil className="mr-2 size-4" />
                {t("Modifier les informations")}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
