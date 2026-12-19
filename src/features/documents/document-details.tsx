"use client"

import { useCallback, useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"
import {
  Archive,
  Download,
  FileClock,
  FileText,
  Pencil,
  Plus,
} from "lucide-react"

import type { DocumentDetailsDto } from "@/lib/api/documents"
import type { MeetingSummaryDto } from "@/lib/api/meetings"

import { archiveDocument } from "@/lib/api/archives"
import {
  addDocumentVersion,
  approveDocument,
  getDocument,
} from "@/lib/api/documents"
import { downloadStoredFile } from "@/lib/api/files"

import { useApiQuery } from "@/hooks/use-api-query"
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
import {
  documentStatuses,
  documentTypes,
  documentVisibilities,
} from "./document-labels"
import { formatDate } from "./utils"

interface Props {
  id: string
  meetings: MeetingSummaryDto[]
  close: () => void
  onEdit: (document: DocumentDetailsDto) => void
  onChanged: (notice: string) => void
  canEdit: boolean
  canApprove: boolean
  canArchive: boolean
}

export function DocumentDetails({
  id,
  meetings,
  close,
  onEdit,
  onChanged,
  canEdit,
  canApprove,
  canArchive,
}: Props) {
  const t = useUiText()
  const [showUpload, setShowUpload] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState("")
  const [validation, setValidation] = useState("")
  const [error, setError] = useState<{ cause: unknown }>()
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const load = useCallback(
    (signal: AbortSignal) => getDocument(id, signal),
    [id]
  )
  const query = useApiQuery(load)
  const item = query.status === "ready" ? query.data : null
  const eligibleArchive =
    canArchive &&
    item?.status === "APPROVED" &&
    (!item.meetingId ||
      meetings.some(
        ({ id, status }) => id === item.meetingId && status !== "IN_PROGRESS"
      ))

  async function run(operation: () => Promise<unknown>, saved?: () => void) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError(undefined)
    try {
      await operation()
      saved?.()
    } catch (cause) {
      setError({ cause })
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  async function submitVersion() {
    setValidation("")
    if (!file) return setValidation(t("Sélectionnez un fichier."))
    if (file.size > 10 * 1024 * 1024)
      return setValidation(t("Fichier supérieur à 10 Mo."))
    await run(
      () => addDocumentVersion(id, file, note.trim()),
      () => {
        setFile(null)
        setNote("")
        setShowUpload(false)
        query.retry()
        onChanged("Version enregistrée.")
      }
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:max-w-xl">
        {!item ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("Document")}</DialogTitle>
              <DialogDescription>
                {t("Informations et historique des versions du document.")}
              </DialogDescription>
            </DialogHeader>
            {query.status === "error" ? (
              <ApiFeedback error={query.error} retry={query.retry} />
            ) : (
              <p role="status">{t("Chargement…")}</p>
            )}
          </>
        ) : (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-3 pr-5">
                <span className="text-xs font-medium tracking-wide text-muted-foreground">
                  {item.reference}
                </span>
                <Badge variant="secondary">
                  {t(documentStatuses[item.status])}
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
                  <p>{t(documentTypes[item.type])}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">{t("Accès")}</p>
                  <p>{t(documentVisibilities[item.visibility])}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {t("Réunion")}
                  </p>
                  <p>
                    {item.meetingId
                      ? (meetings.find(({ id }) => id === item.meetingId)
                          ?.title ?? "—")
                      : t("Non rattaché")}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {t("Dernière modification")}
                  </p>
                  <p>{item.updatedAt ? formatDate(item.updatedAt) : "—"}</p>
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
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t(
                        "Une version historique sans fichier ne peut pas être téléchargée."
                      )}
                    </p>
                  </div>
                  {canEdit && item.status !== "ARCHIVED" && (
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
                      accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                      onChange={(event) => {
                        setFile(event.target.files?.[0] ?? null)
                        setValidation("")
                      }}
                    />
                    <Input
                      value={note}
                      maxLength={5000}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={t("Note de version (facultative)")}
                      aria-label={t("Note de version")}
                    />
                    {validation && (
                      <p className="text-sm text-destructive" role="alert">
                        {validation}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void submitVersion()}
                      >
                        {t("Enregistrer la version")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowUpload(false)}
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
                              {formatDate(version.versionDate ?? "") || "—"} ·{" "}
                              {version.authorName ?? "—"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {version.note}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!version.file || busy}
                          onClick={() => {
                            const file = version.file
                            if (file)
                              void run(() =>
                                downloadStoredFile(file.id, file.originalName)
                              )
                          }}
                          aria-label={t("Télécharger {filename}", {
                            filename: version.filename,
                          })}
                        >
                          <Download className="mr-2 size-4" />
                          {version.file
                            ? t("Télécharger")
                            : t("Fichier indisponible")}
                        </Button>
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
              {error && <ApiFeedback error={error.cause} />}
              {(canApprove || canEdit || eligibleArchive) &&
                item.status !== "ARCHIVED" && (
                  <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
                    {canApprove && item.status === "DRAFT" && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () => approveDocument(id),
                            () => {
                              query.retry()
                              onChanged("Le document a été validé.")
                            }
                          )
                        }
                      >
                        {t("Valider le document")}
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => onEdit(item)}
                      >
                        <Pencil className="mr-2 size-4" />
                        {t("Modifier les informations")}
                      </Button>
                    )}
                    {eligibleArchive && (
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              t("Archiver définitivement ce document ?")
                            )
                          ) {
                            void run(
                              () => archiveDocument(id),
                              () => {
                                query.retry()
                                onChanged("Le document a été archivé.")
                              }
                            )
                          }
                        }}
                      >
                        <Archive className="mr-2 size-4" />
                        {t("Archiver le document")}
                      </Button>
                    )}
                  </div>
                )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
