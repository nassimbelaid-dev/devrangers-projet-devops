"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
} from "lucide-react"

import type { DecisionDto } from "@/lib/api/decisions"
import type { LucideIcon } from "lucide-react"
import type { ActionRecord, ActionStatus, BoardView } from "./types"
import { ACTION_PRIORITIES, ACTION_STATUSES } from "./types"

import { listDecisions } from "@/lib/api/decisions"
import { listMeetings } from "@/lib/api/meetings"
import { hasPermission } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"
import { useDemoCollection, useDemoData } from "@/lib/demo-store"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { ActionForm } from "./action-form"
import { ActionsKanban } from "./actions-kanban"
import { decisionLabels } from "./decision-badge"
import { DecisionDetails } from "./decision-details"
import { DecisionForm } from "./decision-form"
import { DecisionsTable } from "./decisions-table"
import {
  dateToday,
  formatDate,
  isOverdue,
  moveAction,
  normalizedOrder,
} from "./utils"

const actionFilters = ["Toutes les priorités", ...ACTION_PRIORITIES] as const
const decisionFilters = ["all", "PENDING", "ADOPTED", "REJECTED"] as const

function actionBadge(status: ActionStatus, t: (source: string) => string) {
  return (
    <Badge
      variant={
        status === "Terminée"
          ? "default"
          : status === "En cours"
            ? "secondary"
            : "outline"
      }
    >
      {t(status)}
    </Badge>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: number | string
  icon: LucideIcon
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div className="rounded-lg bg-muted p-2.5">
          <Icon className="size-5 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

export function DecisionsActionsClient() {
  const searchParams = useSearchParams()
  const t = useUiText()
  const { user } = useAuth()
  const canManageActions =
    hasPermission(user, "actions", "create") ||
    hasPermission(user, "actions", "delete")
  const isAssignedMember = user?.role === "member" && Boolean(user.memberId)
  const { decisions: demoDecisions, members: linkedMembers } = useDemoData()
  const meetingId = searchParams.get("meeting") ?? undefined
  const detailDecisionId = searchParams.get("decision")
  const newDecision = searchParams.get("newDecision") === "1"
  const canCreateDecision = hasPermission(user, "decisions", "create")
  const [revision, setRevision] = useState(0)
  const loadAdopted = useCallback(
    (signal: AbortSignal) =>
      listDecisions({ status: "ADOPTED", pageSize: 1 }, signal),
    []
  )
  const loadLive = useCallback(
    (signal: AbortSignal) =>
      canCreateDecision
        ? listMeetings({ status: "IN_PROGRESS", pageSize: 1 }, signal)
        : Promise.resolve(null),
    [canCreateDecision]
  )
  const adopted = useApiQuery(loadAdopted, revision)
  const inProgress = useApiQuery(loadLive)
  const hasLiveMeeting =
    inProgress.status === "ready" && Boolean(inProgress.data?.page.total)

  function setDecisionLocation(id?: string, create = false) {
    const url = new URL(window.location.href)
    url.searchParams.delete("action")
    if (id) url.searchParams.set("decision", id)
    else url.searchParams.delete("decision")
    if (create) url.searchParams.set("newDecision", "1")
    else url.searchParams.delete("newDecision")
    window.history.replaceState(null, "", url)
  }

  function refreshDecisions() {
    setRevision((value) => value + 1)
  }

  const memberLabel = useCallback(
    (id: string) =>
      linkedMembers.find((member) => member.id === id)?.name ??
      "Membre inconnu",
    [linkedMembers]
  )
  const [actions, setActions] = useDemoCollection("actions")
  const [operationIssue, setOperationIssue] = useState("")
  const [tab, setView] = useState<BoardView>("kanban")
  const view =
    meetingId ||
    detailDecisionId ||
    newDecision ||
    searchParams.get("view") === "decisions"
      ? "decisions"
      : tab
  const [search, setSearch] = useState("")
  const [priorityFilter, setPriorityFilter] = useState<
    (typeof actionFilters)[number]
  >("Toutes les priorités")
  const [decisionFilter, setDecisionFilter] =
    useState<(typeof decisionFilters)[number]>("all")
  const [actionFormOpen, setActionFormOpen] = useState(false)
  const [editingAction, setEditingAction] = useState<ActionRecord | null>(null)
  const [actionFormVersion, setActionFormVersion] = useState(0)
  const [defaultActionStatus, setDefaultActionStatus] =
    useState<ActionStatus>("À faire")
  const [detailActionId, setDetailActionId] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<string | null>(null)

  const today = dateToday()
  const selectedAction =
    actions.find((item) => item.id === detailActionId) ?? null
  const deleteAction = actions.find((item) => item.id === toDelete)

  useEffect(() => {
    const actionId = searchParams.get("action")
    if (
      actionId &&
      actions.some(
        (item) =>
          item.id === actionId &&
          (!isAssignedMember || item.assigneeId === user?.memberId)
      )
    ) {
      setDetailActionId(actionId)
    }
  }, [searchParams, actions, isAssignedMember, user?.memberId])

  const roleActions = useMemo(
    () =>
      isAssignedMember
        ? actions.filter((action) => action.assigneeId === user?.memberId)
        : actions,
    [actions, isAssignedMember, user?.memberId]
  )
  const filteredActions = useMemo(() => {
    const query = search.toLocaleLowerCase("fr").trim()
    return roleActions.filter((action) => {
      const related = demoDecisions.find(
        (decision) => decision.id === action.decisionId
      )
      const haystack =
        `${action.title} ${action.description} ${memberLabel(action.assigneeId)} ${related?.reference ?? ""}`.toLocaleLowerCase(
          "fr"
        )
      return (
        (!query || haystack.includes(query)) &&
        (priorityFilter === "Toutes les priorités" ||
          action.priority === priorityFilter)
      )
    })
  }, [roleActions, demoDecisions, search, priorityFilter, memberLabel])

  const ongoing = actions.filter(
    (action) => action.status === "En cours"
  ).length
  const completed = actions.filter(
    (action) => action.status === "Terminée"
  ).length
  const overdue = actions.filter((action) => isOverdue(action, today)).length

  function openActionForm(
    item: ActionRecord | null = null,
    status: ActionStatus = "À faire"
  ) {
    if (!canManageActions) return
    setDetailActionId(null)
    setEditingAction(item)
    setDefaultActionStatus(status)
    setActionFormVersion((n) => n + 1)
    setActionFormOpen(true)
  }

  function saveAction(item: ActionRecord) {
    if (!canManageActions)
      return "Votre rôle ne permet pas de créer une action."
    return setActions((current) => {
      const old = current.find((action) => action.id === item.id)
      const updated = old
        ? current.map((action) =>
            action.id === item.id
              ? {
                  ...item,
                  order: old.status === item.status ? old.order : 9999,
                }
              : action
          )
        : [...current, item]
      return normalizedOrder(updated)
    })
  }

  function confirmDelete() {
    if (!canManageActions || !toDelete) return
    const issue = setActions((current) =>
      normalizedOrder(current.filter((item) => item.id !== toDelete))
    )
    setOperationIssue(issue ? t(issue) : "")
    if (!issue) setDetailActionId(null)
    setToDelete(null)
  }

  function changeTab(next: BoardView) {
    setView(next)
    setSearch("")
    setPriorityFilter("Toutes les priorités")
    setDecisionFilter("all")
    const url = new URL(window.location.href)
    url.searchParams.delete("meeting")
    url.searchParams.delete("decision")
    url.searchParams.delete("newDecision")
    url.searchParams.delete("view")
    window.history.replaceState(null, "", url)
  }

  function updateAssignedActionStatus(id: string, status: ActionStatus) {
    if (!isAssignedMember || !user?.memberId) return
    setActions((current) =>
      current.map((action) =>
        action.id === id && action.assigneeId === user.memberId
          ? { ...action, status }
          : action
      )
    )
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      {operationIssue && (
        <p role="alert" className="text-sm text-destructive">
          {operationIssue}
        </p>
      )}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("Décisions et suivi des actions")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Consultez les décisions du comité et suivez les actions.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreateDecision && hasLiveMeeting && (
            <Button
              variant="outline"
              onClick={() => {
                setView("decisions")
                setDecisionLocation(undefined, true)
              }}
            >
              <Plus className="mr-2 size-4" /> {t("Nouvelle décision")}
            </Button>
          )}
          {canManageActions && view !== "decisions" && (
            <Button onClick={() => openActionForm()}>
              <Plus className="mr-2 size-4" /> {t("Nouvelle action")}
            </Button>
          )}
        </div>
      </div>

      {view !== "decisions" && (
        <p className="text-sm text-muted-foreground">
          {t("Actions de suivi de démonstration")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Décisions adoptées")}
          value={adopted.status === "ready" ? adopted.data.page.total : "—"}
          icon={ClipboardCheck}
        />
        {view !== "decisions" && (
          <>
            <StatCard
              label={t("Actions en cours")}
              value={ongoing}
              icon={CalendarClock}
            />
            <StatCard
              label={t("Actions terminées")}
              value={completed}
              icon={CheckCircle2}
            />
            <StatCard
              label={t("Actions en retard")}
              value={overdue}
              icon={TriangleAlert}
            />
          </>
        )}
      </div>

      {adopted.status === "error" && (
        <ApiFeedback error={adopted.error} retry={adopted.retry} />
      )}
      {inProgress.status === "error" && (
        <ApiFeedback error={inProgress.error} retry={inProgress.retry} />
      )}
      <Card>
        <div className="flex flex-col justify-between gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={view === "kanban" ? "default" : "outline"}
              onClick={() => changeTab("kanban")}
            >
              <LayoutGrid className="mr-2 size-4" /> {t("Kanban")}
            </Button>
            <Button
              size="sm"
              variant={view === "list" ? "default" : "outline"}
              onClick={() => changeTab("list")}
            >
              <List className="mr-2 size-4" /> {t("Liste des actions")}
            </Button>
            <Button
              size="sm"
              variant={view === "decisions" ? "default" : "outline"}
              onClick={() => changeTab("decisions")}
            >
              <ClipboardCheck className="mr-2 size-4" /> {t("Décisions")}
            </Button>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
            <div className="relative sm:min-w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t(
                  view === "decisions"
                    ? "Chercher une décision..."
                    : "Chercher une action..."
                )}
                aria-label={t("Rechercher")}
                maxLength={view === "decisions" ? 200 : undefined}
              />
            </div>
            {view === "decisions" ? (
              <Select
                value={decisionFilter}
                onValueChange={(value) =>
                  setDecisionFilter(value as (typeof decisionFilters)[number])
                }
              >
                <SelectTrigger className="sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {decisionFilters.map((status) => (
                    <SelectItem key={status} value={status}>
                      {t(
                        status === "all"
                          ? "Toutes les décisions"
                          : decisionLabels[status]
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Select
                value={priorityFilter}
                onValueChange={(value) =>
                  setPriorityFilter(value as (typeof actionFilters)[number])
                }
              >
                <SelectTrigger className="sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {actionFilters.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {t(priority)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {view === "kanban" && (
          <div className="p-3">
            <ActionsKanban
              actions={filteredActions}
              decisions={demoDecisions}
              onMove={(id, status, beforeId) => {
                if (canManageActions)
                  setActions((current) =>
                    moveAction(current, id, status, beforeId)
                  )
                else if (
                  isAssignedMember &&
                  roleActions.some((action) => action.id === id)
                )
                  updateAssignedActionStatus(id, status)
              }}
              onAdd={(status) => openActionForm(null, status)}
              onDetails={setDetailActionId}
              canAdd={canManageActions}
            />
          </div>
        )}

        {view === "list" && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Action")}</TableHead>
                  <TableHead>{t("Décision")}</TableHead>
                  <TableHead>{t("Responsable")}</TableHead>
                  <TableHead>{t("Échéance")}</TableHead>
                  <TableHead>{t("Priorité")}</TableHead>
                  <TableHead>{t("Statut")}</TableHead>
                  <TableHead className="text-right">{t("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredActions.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-12 text-center text-muted-foreground"
                    >
                      {t("Aucune action trouvée.")}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredActions.map((action) => {
                    const linked = demoDecisions.find(
                      (decision) => decision.id === action.decisionId
                    )
                    return (
                      <TableRow key={action.id}>
                        <TableCell className="min-w-48 font-medium">
                          {action.title}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {linked?.reference ?? "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {memberLabel(action.assigneeId)}
                        </TableCell>
                        <TableCell
                          className={`whitespace-nowrap ${isOverdue(action, today) ? "font-medium text-destructive" : ""}`}
                        >
                          {formatDate(action.dueDate)}
                          {isOverdue(action, today) ? ` · ${t("Retard")}` : ""}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              action.priority === "Haute"
                                ? "destructive"
                                : "outline"
                            }
                          >
                            {t(action.priority)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isAssignedMember ? (
                            <Select
                              value={action.status}
                              onValueChange={(value) =>
                                updateAssignedActionStatus(
                                  action.id,
                                  value as ActionStatus
                                )
                              }
                            >
                              <SelectTrigger className="w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ACTION_STATUSES.map((status) => (
                                  <SelectItem key={status} value={status}>
                                    {t(status)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            actionBadge(action.status, t)
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={t("Voir l'action")}
                              onClick={() => setDetailActionId(action.id)}
                            >
                              <Eye className="size-4" />
                            </Button>
                            {canManageActions && (
                              <>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={t("Modifier l'action")}
                                  onClick={() => openActionForm(action)}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={t("Supprimer l'action")}
                                  onClick={() => setToDelete(action.id)}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
            <p className="p-4 text-xs text-muted-foreground">
              {t("{count} action(s) affichée(s) sur {total}.", {
                count: filteredActions.length,
                total: actions.length,
              })}
            </p>
          </div>
        )}

        {view === "decisions" && (
          <>
            {meetingId && (
              <div className="border-b p-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => changeTab("decisions")}
                >
                  {t("Toutes les réunions")}
                </Button>
              </div>
            )}
            <DecisionsTable
              key={JSON.stringify([meetingId, decisionFilter, search])}
              meetingId={meetingId}
              status={decisionFilter === "all" ? undefined : decisionFilter}
              search={search}
              revision={revision}
              view={(id) => {
                setView("decisions")
                setDecisionLocation(id)
              }}
            />
          </>
        )}
      </Card>

      {actionFormOpen && (
        <ActionForm
          key={actionFormVersion}
          open={actionFormOpen}
          initial={editingAction}
          decisions={demoDecisions}
          defaultDecisionId=""
          defaultStatus={defaultActionStatus}
          onOpenChange={setActionFormOpen}
          onSave={saveAction}
        />
      )}

      {newDecision && canCreateDecision && (
        <DecisionForm
          initialMeetingId={meetingId}
          close={() => setDecisionLocation()}
          saved={(decision: DecisionDto) => {
            setView("decisions")
            setDecisionFilter("all")
            setSearch("")
            refreshDecisions()
            setDecisionLocation(decision.id)
          }}
        />
      )}
      {detailDecisionId && (
        <DecisionDetails
          id={detailDecisionId}
          revision={revision}
          onChanged={refreshDecisions}
          close={() => {
            setView("decisions")
            setDecisionLocation()
          }}
        />
      )}

      <Dialog
        open={Boolean(selectedAction)}
        onOpenChange={(open) => {
          if (!open) setDetailActionId(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedAction?.title}</DialogTitle>
            <DialogDescription>
              {t("Détails de l'action et de son avancement.")}
            </DialogDescription>
          </DialogHeader>
          {selectedAction && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                {actionBadge(selectedAction.status, t)}
                <Badge
                  variant={
                    selectedAction.priority === "Haute"
                      ? "destructive"
                      : "outline"
                  }
                >
                  {t("Priorité")} {t(selectedAction.priority)}
                </Badge>
              </div>
              <div>
                <p className="font-medium">{t("Description")}</p>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                  {selectedAction.description || t("Aucune description.")}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="font-medium">{t("Responsable")}</p>
                  <p className="mt-1 text-muted-foreground">
                    {memberLabel(selectedAction.assigneeId)}
                  </p>
                </div>
                <div>
                  <p className="font-medium">{t("Échéance")}</p>
                  <p className="mt-1 text-muted-foreground">
                    {formatDate(selectedAction.dueDate)}
                  </p>
                </div>
              </div>
              <div>
                <p className="font-medium">{t("Décision rattachée")}</p>
                <p className="mt-1 text-muted-foreground">
                  {demoDecisions.find(
                    (item) => item.id === selectedAction.decisionId
                  )?.reference ?? t("Aucune")}
                </p>
              </div>
              {isAssignedMember && (
                <div className="space-y-2">
                  <p className="font-medium">
                    {t("Mettre à jour mon avancement")}
                  </p>
                  <Select
                    value={selectedAction.status}
                    onValueChange={(value) =>
                      updateAssignedActionStatus(
                        selectedAction.id,
                        value as ActionStatus
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACTION_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(status)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDetailActionId(null)}>
              {t("Fermer")}
            </Button>
            {canManageActions && selectedAction && (
              <Button onClick={() => openActionForm(selectedAction)}>
                <Pencil className="mr-2 size-4" /> {t("Modifier")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => {
          if (!open) setToDelete(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Confirmer la suppression ?")}</DialogTitle>
            <DialogDescription>
              {deleteAction
                ? t("Supprimer l'action « {title} » ?", {
                    title: deleteAction.title,
                  })
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setToDelete(null)}>
              {t("Annuler")}
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              {t("Supprimer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
