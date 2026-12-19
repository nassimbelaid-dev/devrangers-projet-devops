"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { Archive, CheckCircle2, Download, RotateCcw, Save } from "lucide-react"

import type { MinutesDetailDto } from "@/lib/api/minutes"

import {
  archiveMinutes,
  returnMinutes,
  signMinutes,
  submitMinutes,
  updateMinutes,
} from "@/lib/api/minutes"
import { hasPermission } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { projectMinutes } from "./minutes-content"
import { MinutesPreview } from "./minutes-preview"
import { printMinutes } from "./utils"

interface Props {
  minutes: MinutesDetailDto
  onChanged: () => void
}

export function MinutesEditor({ minutes, onChanged }: Props) {
  const t = useUiText()
  const { user } = useAuth()
  const [current, setCurrent] = useState(minutes)
  const { minutes: projected, content } = useMemo(
    () => projectMinutes(current),
    [current]
  )
  const [summary, setSummary] = useState(minutes.summary)
  const [nextSteps, setNextSteps] = useState(minutes.nextSteps)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState<{ cause: unknown }>()
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const form = { ...projected, summary, nextSteps }
  const isLocked = current.status === "SIGNED" || current.status === "ARCHIVED"
  const canDraft = hasPermission(user, "minutes", "edit")
  const canSign = hasPermission(user, "minutes", "approve")
  const canArchive = hasPermission(user, "minutes", "archive")
  const changed = current.summary !== summary || current.nextSteps !== nextSteps

  useEffect(() => {
    setCurrent(minutes)
    setSummary(minutes.summary)
    setNextSteps(minutes.nextSteps)
  }, [minutes])

  async function run(task: () => Promise<MinutesDetailDto>, notice: string) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError(undefined)
    setFeedback("")
    try {
      const saved = await task()
      setCurrent(saved)
      setSummary(saved.summary)
      setNextSteps(saved.nextSteps)
      setFeedback(t(notice))
      onChanged()
    } catch (cause) {
      setError({ cause })
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const saveDraft = () => updateMinutes(current.id, { summary, nextSteps })
  function save() {
    void run(saveDraft, "Brouillon enregistré.")
  }

  function validate() {
    if (!summary.trim() || !form.presentMemberIds.length) {
      setFeedback(
        t(
          "Ajoutez au moins un membre présent et un compte rendu avant de soumettre le PV."
        )
      )
      return
    }
    void run(async () => {
      if (changed) {
        const saved = await saveDraft()
        setCurrent(saved)
        onChanged()
      }
      return submitMinutes(current.id)
    }, "Le PV est transmis au président pour signature.")
  }

  function sign() {
    if (!window.confirm(t("Confirmer la signature du PV ?"))) return
    void run(
      () => signMinutes(current.id, current.version),
      "Signature enregistrée. Le PV est maintenant verrouillé."
    )
  }

  function returnForCorrection() {
    const note = window.prompt(t("Note de correction obligatoire"))?.trim()
    if (note === undefined) return
    if (!note || note.length > 5000) {
      setFeedback(
        t("Saisissez une note de correction de 1 à 5 000 caractères.")
      )
      return
    }
    void run(
      () => returnMinutes(current.id, note),
      "Le PV a été retourné au secrétaire pour correction."
    )
  }

  function archive() {
    if (!window.confirm(t("Archiver définitivement ce PV signé ?"))) return
    void run(() => archiveMinutes(current.id), "Le PV signé a été archivé.")
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{form.reference}</span>
          <Badge variant={isLocked ? "secondary" : "outline"}>
            {t(form.status)}
          </Badge>
          <span className="text-xs text-muted-foreground">v{form.version}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!printMinutes(form, content))
                setFeedback(
                  t(
                    "Impossible d'ouvrir l'impression : autorisez les fenêtres contextuelles."
                  )
                )
            }}
          >
            <Download className="mr-2 size-4" />
            {t("Imprimer / PDF")}
          </Button>
          {canDraft && form.status === "Brouillon" && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !changed}
                onClick={save}
              >
                <Save className="mr-2 size-4" />
                {t("Enregistrer")}
              </Button>
              <Button
                size="sm"
                disabled={busy || current.meeting.status !== "CLOSED"}
                onClick={validate}
              >
                <CheckCircle2 className="mr-2 size-4" />
                {t("Soumettre au président")}
              </Button>
            </>
          )}
          {canSign && form.status === "À signer" && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={returnForCorrection}
              >
                <RotateCcw className="mr-2 size-4" />
                {t("Demander une correction")}
              </Button>
              <Button size="sm" disabled={busy} onClick={sign}>
                <CheckCircle2 className="mr-2 size-4" />
                {t("Signer le PV")}
              </Button>
            </>
          )}
          {canArchive && form.status === "Signé" && (
            <Button size="sm" disabled={busy} onClick={archive}>
              <Archive className="mr-2 size-4" />
              {t("Archiver le PV")}
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-10 xl:grid-cols-2">
        <section className="min-w-0 space-y-8">
          <div className="space-y-2 border-b pb-5">
            <h3 className="text-lg font-semibold tracking-tight">
              {t("Contenu du procès-verbal")}
            </h3>
            <p className="text-sm leading-6 text-muted-foreground">
              {t(
                "Complétez le compte rendu et vérifiez les présences avant validation."
              )}
            </p>
          </div>
          <fieldset
            disabled={busy || !canDraft || current.status !== "DRAFT"}
            className="space-y-7 disabled:opacity-70"
          >
            <div className="space-y-3">
              <Label>{t("Feuille de présence liée à la réunion")}</Label>
              <div className="divide-y rounded-xl border px-4">
                {(content?.meeting.participantIds ?? []).map((id) => {
                  const member = content?.members.find((item) => item.id === id)
                  const presence = content?.meeting.attendance?.[id]
                  return (
                    <div
                      key={id}
                      className="flex min-h-12 items-center gap-3 py-3 text-sm"
                    >
                      <span className="font-medium">
                        {member?.name ?? t("Inconnu")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(member?.role ?? "Membre")}
                      </span>
                      <Badge
                        className="ml-auto"
                        variant={presence === true ? "secondary" : "outline"}
                      >
                        {presence === true
                          ? t("Présent")
                          : presence === false
                            ? t("Absent")
                            : t("Non renseigné")}
                      </Badge>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {t(
                  "Les présences sont reprises automatiquement depuis la réunion."
                )}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="minutes-summary">
                {t("Déroulement et échanges *")}
              </Label>
              <Textarea
                id="minutes-summary"
                rows={7}
                value={form.summary}
                onChange={(event) => setSummary(event.target.value)}
                maxLength={20_000}
                placeholder={t("Résumez les échanges et les conclusions…")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="minutes-actions">{t("Suites à donner")}</Label>
              <Textarea
                id="minutes-actions"
                rows={4}
                value={form.nextSteps}
                onChange={(event) => setNextSteps(event.target.value)}
                maxLength={10_000}
                placeholder={t("Actions, responsables ou échéances évoquées…")}
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("Secrétaire")}</Label>
                <p className="rounded-md border px-3 py-2 text-sm">
                  {form.secretary || "—"}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t("Président")}</Label>
                <p className="rounded-md border px-3 py-2 text-sm">
                  {form.president || "—"}
                </p>
              </div>
            </div>
          </fieldset>
          {current.status === "DRAFT" && current.correctionNote && (
            <p className="whitespace-pre-wrap rounded-lg border px-4 py-3 text-sm">
              <strong>{t("Note de correction")}</strong>
              <br />
              {current.correctionNote}
            </p>
          )}
          {error && <ApiFeedback error={error.cause} />}
          {feedback && (
            <p
              role="status"
              className="rounded-lg border px-4 py-3 text-sm text-muted-foreground"
            >
              {feedback}
            </p>
          )}
          {isLocked && (
            <p className="text-xs text-muted-foreground">
              {t(
                "Une fois signé, le PV est verrouillé. L'archiviste peut classer la version signée."
              )}
            </p>
          )}
        </section>
        <section className="min-w-0 space-y-4">
          <div>
            <h3 className="text-lg font-semibold">{t("Aperçu")}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("Mis à jour automatiquement pendant la saisie.")}
            </p>
          </div>
          <MinutesPreview minutes={form} content={content} />
        </section>
      </div>
    </div>
  )
}
