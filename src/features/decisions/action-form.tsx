"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"

import type {
  ActionDto,
  CreateActionInput,
  DecisionDto,
} from "@/lib/api/actions"
import type { MemberDto } from "@/lib/api/committee"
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
  actionPriorities,
  actionPriorityLabels,
  actionStatusLabels,
  actionStatuses,
} from "./action-labels"

type ActionFields = Required<CreateActionInput>

interface ActionFormProps {
  open: boolean
  initial: ActionDto | null
  decisions: Pick<DecisionDto, "id" | "reference" | "title" | "decisionDate">[]
  members: Pick<MemberDto, "id" | "fullName">[]
  defaultStatus: ActionDto["status"]
  defaultDecisionId: string | null
  busy: boolean
  lookupFeedback?: React.ReactNode
  lookupPending: boolean
  onOpenChange: (open: boolean) => void
  onSave: (fields: ActionFields) => Promise<void>
}

export function actionFields(action: ActionDto): ActionFields {
  return {
    title: action.title,
    description: action.description,
    assigneeMemberId: action.assignee.id,
    dueDate: action.dueDate,
    priority: action.priority,
    decisionId: action.decision?.id ?? null,
    status: action.status,
  }
}

export function ActionForm({
  open,
  initial,
  decisions,
  members,
  defaultStatus,
  defaultDecisionId,
  busy,
  lookupFeedback,
  lookupPending,
  onOpenChange,
  onSave,
}: ActionFormProps) {
  const t = useUiText()
  const [form, setForm] = useState<ActionFields>(() =>
    initial
      ? actionFields(initial)
      : {
          title: "",
          description: "",
          assigneeMemberId: "",
          dueDate: "",
          priority: "NORMAL",
          decisionId: defaultDecisionId,
          status: defaultStatus,
        }
  )
  const [error, setError] = useState("")
  const [apiError, setApiError] = useState<{ cause: unknown } | null>(null)

  function change<K extends keyof ActionFields>(
    key: K,
    value: ActionFields[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }))
    setError("")
    setApiError(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || lookupPending) return
    if (!form.title.trim() || !form.assigneeMemberId || !form.dueDate) {
      setError(t("Le titre, le responsable et l'échéance sont obligatoires."))
      return
    }
    if (!members.some(({ id }) => id === form.assigneeMemberId)) {
      setError(t("Le responsable sélectionné n'existe plus dans l'annuaire."))
      return
    }
    if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(form.dueDate)) {
      setError(t("La date d'échéance de l'action est invalide."))
      return
    }
    const decision = decisions.find(({ id }) => id === form.decisionId)
    if (form.decisionId && !decision) {
      setError(
        t(
          "L'action doit être liée à une décision adoptée (ou rester sans décision)."
        )
      )
      return
    }
    if (decision && form.dueDate < decision.decisionDate) {
      setError(
        t("L'échéance d'une action ne peut précéder la décision associée.")
      )
      return
    }
    setApiError(null)
    try {
      await onSave({
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
      })
      onOpenChange(false)
    } catch (cause) {
      setApiError({ cause })
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t(initial ? "Modifier l'action" : "Nouvelle action")}
          </DialogTitle>
          <DialogDescription>
            {t(
              initial
                ? "Modifiez les informations de suivi. Le statut se change depuis la liste ou les détails."
                : "Attribuez une responsabilité, une échéance et un statut."
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          {lookupFeedback}
          <fieldset disabled={busy} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="action-title">
                {t("Intitulé de l'action *")}
              </Label>
              <Input
                id="action-title"
                value={form.title}
                onChange={(event) => change("title", event.target.value)}
                placeholder={t("Ex. Préparer la synthèse du rapport")}
                maxLength={160}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="action-description">{t("Description")}</Label>
              <Textarea
                id="action-description"
                rows={3}
                maxLength={10000}
                value={form.description}
                onChange={(event) => change("description", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="action-decision">
                {t("Décision associée (facultatif)")}
              </Label>
              <Select
                value={form.decisionId || "none"}
                disabled={busy}
                onValueChange={(value) =>
                  change("decisionId", value === "none" ? null : value)
                }
              >
                <SelectTrigger id="action-decision">
                  <SelectValue placeholder={t("Sans décision associée")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {t("Sans décision associée")}
                  </SelectItem>
                  {decisions.map((decision) => (
                    <SelectItem key={decision.id} value={decision.id}>
                      {decision.reference} — {decision.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="action-assignee">{t("Responsable *")}</Label>
                <Select
                  value={form.assigneeMemberId}
                  disabled={busy || lookupPending}
                  onValueChange={(value) => change("assigneeMemberId", value)}
                >
                  <SelectTrigger id="action-assignee">
                    <SelectValue placeholder={t("Sélectionner un membre")} />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="action-date">{t("Échéance *")}</Label>
                <Input
                  id="action-date"
                  type="date"
                  value={form.dueDate}
                  onChange={(event) => change("dueDate", event.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="action-priority">{t("Priorité")}</Label>
                <Select
                  value={form.priority}
                  disabled={busy}
                  onValueChange={(value) =>
                    change("priority", value as ActionDto["priority"])
                  }
                >
                  <SelectTrigger id="action-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {actionPriorities.map((priority) => (
                      <SelectItem key={priority} value={priority}>
                        {t(actionPriorityLabels[priority])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!initial && (
                <div className="space-y-2">
                  <Label htmlFor="action-status">
                    {t("État d'avancement")}
                  </Label>
                  <Select
                    value={form.status}
                    disabled={busy}
                    onValueChange={(value) =>
                      change("status", value as ActionDto["status"])
                    }
                  >
                    <SelectTrigger id="action-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {actionStatuses.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(actionStatusLabels[status])}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </fieldset>
          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {apiError && <ApiFeedback error={apiError.cause} />}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {t("Annuler")}
            </Button>
            <Button type="submit" disabled={busy || lookupPending}>
              {t(initial ? "Enregistrer" : "Créer l'action")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
