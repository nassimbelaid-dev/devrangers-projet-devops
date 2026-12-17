"use client"

import { useCallback, useRef, useState } from "react"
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

import type { ActionDto, CreateActionInput } from "@/lib/api/actions"
import type { AuthUser } from "@/lib/auth/permissions"
import type { LucideIcon } from "lucide-react"
import type { BoardView, DecisionStatus } from "./types"
import { DECISION_STATUSES } from "./types"

import {
  createAction,
  deleteAction,
  getAction,
  getActionKanban,
  listActionAssignees,
  listActionDecisions,
  listAllActions,
  moveActionCard,
  updateAction,
  updateActionStatus,
} from "@/lib/api/actions"
import { listCalendarMeetings } from "@/lib/api/meetings"
import { hasPermission } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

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
import { ActionForm, actionFields } from "./action-form"
import {
  actionPriorities,
  actionPriorityLabels,
  actionStatusLabels,
  actionStatuses,
  decisionStatusLabels,
} from "./action-labels"
import { ActionsKanban } from "./actions-kanban"
import { formatDate } from "./utils"

const decisionFilters = ["Toutes les décisions", ...DECISION_STATUSES] as const

function decisionBadge(status: DecisionStatus, t: (source: string) => string) {
  return (
    <Badge
      variant={
        status === "Rejetée"
          ? "destructive"
          : status === "Adoptée"
            ? "default"
            : "outline"
      }
    >
      {t(status)}
    </Badge>
  )
}

function actionBadge(
  status: ActionDto["status"],
  t: (source: string) => string
) {
  return (
    <Badge
      variant={
        status === "DONE"
          ? "default"
          : status === "IN_PROGRESS"
            ? "secondary"
            : "outline"
      }
    >
      {t(actionStatusLabels[status])}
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
  const { user } = useAuth()
  if (!user) return null
  const actionId = searchParams.get("action")
  const decisionId = searchParams.get("decision")
  return (
    <DecisionsActions
      key={JSON.stringify([
        user.id,
        user.role,
        user.member?.id,
        actionId,
        decisionId,
      ])}
      user={user}
      actionId={actionId}
      decisionId={actionId ? null : decisionId}
    />
  )
}

function DecisionsActions({
  user,
  actionId,
  decisionId,
}: {
  user: AuthUser
  actionId: string | null
  decisionId: string | null
}) {
  const t = useUiText()
  const canManageActions = hasPermission(user, "actions", "create")
  const memberId = user.member?.id
  const isAssignedMember = user.role === "member" && Boolean(memberId)
  const canChangeStatus = (card: ActionDto) =>
    hasPermission(user, "actions", "edit") &&
    (canManageActions || (isAssignedMember && card.assignee.id === memberId))
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [operationIssue, setOperationIssue] = useState<{
    cause: unknown
  } | null>(null)
  const [view, setView] = useState<BoardView>(
    decisionId ? "decisions" : "kanban"
  )
  const [search, setSearch] = useState("")
  const [priorityFilter, setPriorityFilter] = useState<
    ActionDto["priority"] | "all"
  >("all")
  const [decisionFilter, setDecisionFilter] = useState<
    (typeof decisionFilters)[number]
  >("Toutes les décisions")
  const [form, setForm] = useState<{
    initial: ActionDto | null
    status: ActionDto["status"]
    decisionId: string | null
  } | null>(null)
  const [detailDecisionId, setDetailDecisionId] = useState(decisionId)
  const [detailActionId, setDetailActionId] = useState(actionId)
  const [deleteTarget, setDeleteTarget] = useState<ActionDto | null>(null)

  const list = useApiQuery(listAllActions, revision)
  const board = useApiQuery(getActionKanban, revision)
  const loadDecisions = useCallback(
    (signal: AbortSignal) =>
      listActionDecisions(signal, user.role === "member"),
    [user.role]
  )
  const decisionQuery = useApiQuery(loadDecisions)
  const loadMembers = useCallback(
    (signal: AbortSignal) =>
      form ? listActionAssignees(signal) : Promise.resolve([]),
    [form]
  )
  const memberQuery = useApiQuery(loadMembers)
  const needsMeetings = view === "decisions" || Boolean(detailDecisionId)
  const loadMeetings = useCallback(
    (signal: AbortSignal) =>
      needsMeetings ? listCalendarMeetings({}, signal) : Promise.resolve([]),
    [needsMeetings]
  )
  const meetingQuery = useApiQuery(loadMeetings)
  const loadDetail = useCallback(
    (signal: AbortSignal) =>
      detailActionId
        ? getAction(detailActionId, signal)
        : Promise.resolve(null),
    [detailActionId]
  )
  const detail = useApiQuery(loadDetail, revision)
  const selectedAction = detail.status === "ready" ? detail.data : null
  const actions = list.status === "ready" ? list.data : []
  const decisions = decisionQuery.status === "ready" ? decisionQuery.data : []
  const meetings = meetingQuery.status === "ready" ? meetingQuery.data : []
  const selectedDecision = decisions.find(
    (item) => item.id === detailDecisionId
  )
  const meetingLabel = (id: string) =>
    meetings.find((meeting) => meeting.id === id)?.title ?? "—"
  const formDecisions = decisions.filter((item) => item.status === "ADOPTED")
  const originalDecision = form?.initial?.decision
  const formMembers = memberQuery.status === "ready" ? memberQuery.data : []
  const originalAssignee = form?.initial?.assignee
  const query = search.toLocaleLowerCase("fr").trim()
  const matchesAction = (action: ActionDto) =>
    (priorityFilter === "all" || action.priority === priorityFilter) &&
    `${action.title} ${action.description} ${action.assignee.fullName} ${action.decision?.reference ?? ""}`
      .toLocaleLowerCase("fr")
      .includes(query)

  const filteredActions = actions.filter(matchesAction)
  const actionFiltersActive = Boolean(query) || priorityFilter !== "all"
  const filteredDecisions = decisions.filter((decision) => {
    const status = decisionStatusLabels[decision.status]
    const text = `${decision.reference} ${decision.title} ${decision.description} ${meetingLabel(decision.meetingId)}`
    return (
      (decisionFilter === "Toutes les décisions" ||
        status === decisionFilter) &&
      text.toLocaleLowerCase("fr").includes(query)
    )
  })

  function openActionForm(
    initial: ActionDto | null = null,
    status: ActionDto["status"] = "TODO",
    linkedId: string | null = null
  ) {
    if (!canManageActions || busy) return
    setDetailDecisionId(null)
    setDetailActionId(null)
    setForm({ initial, status, decisionId: linkedId })
  }

  async function mutate(operation: () => Promise<unknown>) {
    if (pending.current) throw new Error("Une opération est déjà en cours.")
    pending.current = true
    setBusy(true)
    setOperationIssue(null)
    try {
      await operation()
    } finally {
      // Une réponse perdue ou un conflit peut aussi laisser la projection périmée.
      setRevision((value) => value + 1)
      pending.current = false
      setBusy(false)
    }
  }

  async function saveAction(fields: Required<CreateActionInput>) {
    if (!canManageActions || !form) return
    const { status, ...management } = fields
    const initial = form.initial
    if (!initial) {
      await mutate(() => createAction({ ...management, status }))
      return
    }
    const original = actionFields(initial)
    const patch = Object.fromEntries(
      (Object.keys(management) as (keyof typeof management)[])
        .filter((key) => management[key] !== original[key])
        .map((key) => [key, management[key]])
    )
    if (Object.keys(patch).length > 0)
      await mutate(() => updateAction(initial.id, patch))
  }

  function changeTab(next: BoardView) {
    setView(next)
    setSearch("")
    setPriorityFilter("all")
    setDecisionFilter("Toutes les décisions")
  }

  function changeStatus(card: ActionDto, status: ActionDto["status"]) {
    if (!canChangeStatus(card) || card.status === status) return
    void mutate(() => updateActionStatus(card.id, status)).catch(
      (cause: unknown) => setOperationIssue({ cause })
    )
  }

  function moveCard(
    card: ActionDto,
    status: ActionDto["status"],
    position: number
  ) {
    if (!canManageActions) {
      changeStatus(card, status)
      return
    }
    void mutate(() => moveActionCard(card.id, { status, position })).catch(
      (cause: unknown) => setOperationIssue({ cause })
    )
  }

  async function confirmDelete() {
    if (!canManageActions || !deleteTarget || busy) return
    try {
      await mutate(() => deleteAction(deleteTarget.id))
      setDetailActionId(null)
    } catch (cause) {
      setOperationIssue({ cause })
    } finally {
      setDeleteTarget(null)
    }
  }

  function lookupFeedback() {
    if (memberQuery.status === "error")
      return <ApiFeedback error={memberQuery.error} retry={memberQuery.retry} />
    if (memberQuery.status === "loading")
      return <p role="status">{t("Chargement…")}</p>
    if (decisionQuery.status === "error")
      return (
        <ApiFeedback error={decisionQuery.error} retry={decisionQuery.retry} />
      )
    if (decisionQuery.status === "loading")
      return <p role="status">{t("Chargement…")}</p>
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      {operationIssue && !detailActionId && (
        <ApiFeedback error={operationIssue.cause} />
      )}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("Décisions et suivi des actions")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "Consultez les décisions adoptées et suivez les responsabilités et les échéances sur un tableau Kanban."
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageActions && (
            <Button disabled={busy} onClick={() => openActionForm()}>
              <Plus className="mr-2 size-4" /> {t("Nouvelle action")}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Décisions adoptées")}
          value={decisionQuery.status === "ready" ? formDecisions.length : "—"}
          icon={ClipboardCheck}
        />
        <StatCard
          label={t("Actions en cours")}
          value={
            list.status === "ready"
              ? actions.filter((action) => action.status === "IN_PROGRESS")
                  .length
              : "—"
          }
          icon={CalendarClock}
        />
        <StatCard
          label={t("Actions terminées")}
          value={
            list.status === "ready"
              ? actions.filter((action) => action.status === "DONE").length
              : "—"
          }
          icon={CheckCircle2}
        />
        <StatCard
          label={t("Actions en retard")}
          value={
            list.status === "ready"
              ? actions.filter((action) => action.overdue).length
              : "—"
          }
          icon={TriangleAlert}
        />
      </div>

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
                      {t(status)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Select
                value={priorityFilter}
                onValueChange={(value) =>
                  setPriorityFilter(value as typeof priorityFilter)
                }
              >
                <SelectTrigger className="sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("Toutes les priorités")}
                  </SelectItem>
                  {actionPriorities.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {t(actionPriorityLabels[priority])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {view !== "decisions" && list.status === "error" && (
          <ApiFeedback error={list.error} retry={list.retry} />
        )}
        {view === "kanban" && (
          <div className="p-3">
            {board.status === "error" && (
              <ApiFeedback error={board.error} retry={board.retry} />
            )}
            {(board.status === "loading" ||
              (actionFiltersActive && list.status === "loading")) && (
              <p role="status">{t("Chargement…")}</p>
            )}
            {board.status === "ready" &&
              (!actionFiltersActive || list.status === "ready") && (
                <ActionsKanban
                  columns={
                    actionFiltersActive
                      ? board.data.columns.map((column) => ({
                          ...column,
                          complete: true,
                          cards: filteredActions.filter(
                            (action) => action.status === column.status
                          ),
                        }))
                      : board.data.columns
                  }
                  columnLimit={board.data.columnLimit}
                  onMove={moveCard}
                  onAdd={(status) => openActionForm(null, status)}
                  onDetails={setDetailActionId}
                  canAdd={canManageActions}
                  canDrag={canManageActions || isAssignedMember}
                  busy={busy}
                  filtered={actionFiltersActive}
                />
              )}
          </div>
        )}

        {view === "list" && list.status === "loading" && (
          <p className="p-4" role="status">
            {t("Chargement…")}
          </p>
        )}
        {view === "list" && list.status === "ready" && (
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
                  filteredActions.map((action) => (
                    <TableRow key={action.id}>
                      <TableCell className="min-w-48 font-medium">
                        {action.title}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {action.decision?.reference ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {action.assignee.fullName}
                      </TableCell>
                      <TableCell
                        className={`whitespace-nowrap ${action.overdue ? "font-medium text-destructive" : ""}`}
                      >
                        {formatDate(action.dueDate)}
                        {action.overdue ? ` · ${t("Retard")}` : ""}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            action.priority === "HIGH"
                              ? "destructive"
                              : "outline"
                          }
                        >
                          {t(actionPriorityLabels[action.priority])}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {canChangeStatus(action) ? (
                          <Select
                            value={action.status}
                            disabled={busy}
                            onValueChange={(value) =>
                              changeStatus(action, value as ActionDto["status"])
                            }
                          >
                            <SelectTrigger
                              className="w-32"
                              aria-label={t("État d'avancement")}
                            >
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
                                disabled={busy}
                                onClick={() => setDeleteTarget(action)}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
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

        {view === "decisions" && decisionQuery.status === "loading" && (
          <p className="p-4" role="status">
            {t("Chargement…")}
          </p>
        )}
        {view === "decisions" && decisionQuery.status === "error" && (
          <ApiFeedback
            error={decisionQuery.error}
            retry={decisionQuery.retry}
          />
        )}
        {view === "decisions" && meetingQuery.status === "error" && (
          <ApiFeedback error={meetingQuery.error} retry={meetingQuery.retry} />
        )}
        {view === "decisions" && decisionQuery.status === "ready" && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Référence")}</TableHead>
                  <TableHead>{t("Décision")}</TableHead>
                  <TableHead>{t("Réunion")}</TableHead>
                  <TableHead>{t("Date")}</TableHead>
                  <TableHead>{t("Actions liées")}</TableHead>
                  <TableHead>{t("Statut")}</TableHead>
                  <TableHead className="text-right">{t("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDecisions.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-12 text-center text-muted-foreground"
                    >
                      {t("Aucune décision trouvée.")}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDecisions.map((decision) => (
                    <TableRow key={decision.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {decision.reference}
                      </TableCell>
                      <TableCell className="min-w-56 font-medium">
                        {decision.title}
                      </TableCell>
                      <TableCell className="min-w-40 text-sm">
                        {meetingLabel(decision.meetingId)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(decision.decisionDate)}
                      </TableCell>
                      <TableCell>
                        {list.status === "ready"
                          ? actions.filter(
                              (action) => action.decision?.id === decision.id
                            ).length
                          : "—"}
                      </TableCell>
                      <TableCell>
                        {decisionBadge(
                          decisionStatusLabels[decision.status],
                          t
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t("Voir la décision")}
                            onClick={() => setDetailDecisionId(decision.id)}
                          >
                            <Eye className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            <p className="p-4 text-xs text-muted-foreground">
              {t("{count} décision(s) affichée(s) sur {total}.", {
                count: filteredDecisions.length,
                total: decisions.length,
              })}
            </p>
          </div>
        )}
      </Card>

      {form && (
        <ActionForm
          open
          initial={form.initial}
          decisions={
            originalDecision &&
            !formDecisions.some(({ id }) => id === originalDecision.id)
              ? [...formDecisions, originalDecision]
              : formDecisions
          }
          members={
            originalAssignee &&
            !formMembers.some(({ id }) => id === originalAssignee.id)
              ? [...formMembers, originalAssignee]
              : formMembers
          }
          defaultStatus={form.status}
          defaultDecisionId={form.decisionId}
          busy={busy}
          lookupPending={
            memberQuery.status !== "ready" || decisionQuery.status === "loading"
          }
          lookupFeedback={lookupFeedback()}
          onOpenChange={(open) => {
            if (!open) setForm(null)
          }}
          onSave={saveAction}
        />
      )}

      <Dialog
        open={Boolean(detailDecisionId)}
        onOpenChange={(open) => {
          if (!open) setDetailDecisionId(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {selectedDecision
                ? `${selectedDecision.reference} — ${selectedDecision.title}`
                : t("Décision")}
            </DialogTitle>
            <DialogDescription>
              {t("Détails de la décision et actions de suivi associées.")}
            </DialogDescription>
          </DialogHeader>
          {decisionQuery.status === "loading" && (
            <p role="status">{t("Chargement…")}</p>
          )}
          {decisionQuery.status === "error" && (
            <ApiFeedback
              error={decisionQuery.error}
              retry={decisionQuery.retry}
            />
          )}
          {decisionQuery.status === "ready" && !selectedDecision && (
            <p>{t("Décision introuvable.")}</p>
          )}
          {selectedDecision && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {decisionBadge(
                  decisionStatusLabels[selectedDecision.status],
                  t
                )}
                <span className="text-muted-foreground">
                  {formatDate(selectedDecision.decisionDate)}
                </span>
              </div>
              <div>
                <p className="font-medium">{t("Réunion associée")}</p>
                <p className="mt-1 text-muted-foreground">
                  {meetingLabel(selectedDecision.meetingId)}
                </p>
              </div>
              <div>
                <p className="font-medium">{t("Description")}</p>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                  {selectedDecision.description || t("Aucune description.")}
                </p>
              </div>
              <div className="space-y-2 border-t pt-4">
                <p className="font-medium">
                  {t("Actions de suivi")} (
                  {list.status === "ready"
                    ? actions.filter(
                        (item) => item.decision?.id === selectedDecision.id
                      ).length
                    : "—"}
                  )
                </p>
                {list.status === "error" && (
                  <ApiFeedback error={list.error} retry={list.retry} />
                )}
                {list.status === "ready" &&
                  actions.filter(
                    (item) => item.decision?.id === selectedDecision.id
                  ).length === 0 && (
                    <p className="text-muted-foreground">
                      {t("Aucune action associée.")}
                    </p>
                  )}
                {actions
                  .filter((item) => item.decision?.id === selectedDecision.id)
                  .map((action) => (
                    <div
                      key={action.id}
                      className="flex items-center justify-between gap-2 rounded-lg border p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">{action.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {action.assignee.fullName} ·{" "}
                          {formatDate(action.dueDate)}
                        </p>
                      </div>
                      {actionBadge(action.status, t)}
                    </div>
                  ))}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDetailDecisionId(null)}>
              {t("Fermer")}
            </Button>
            {canManageActions && selectedDecision?.status === "ADOPTED" && (
              <Button
                onClick={() =>
                  openActionForm(null, "TODO", selectedDecision.id)
                }
              >
                <Plus className="mr-2 size-4" /> {t("Ajouter une action")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detailActionId)}
        onOpenChange={(open) => {
          if (!open) setDetailActionId(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedAction?.title ?? t("Action")}</DialogTitle>
            <DialogDescription>
              {t("Détails de l'action et de son avancement.")}
            </DialogDescription>
          </DialogHeader>
          {detail.status === "loading" && (
            <p role="status">{t("Chargement…")}</p>
          )}
          {detail.status === "error" && (
            <ApiFeedback error={detail.error} retry={detail.retry} />
          )}
          {operationIssue && <ApiFeedback error={operationIssue.cause} />}
          {selectedAction && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                {actionBadge(selectedAction.status, t)}
                <Badge
                  variant={
                    selectedAction.priority === "HIGH"
                      ? "destructive"
                      : "outline"
                  }
                >
                  {t("Priorité")}{" "}
                  {t(actionPriorityLabels[selectedAction.priority])}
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
                    {selectedAction.assignee.fullName}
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
                  {selectedAction.decision?.reference ?? "—"}
                </p>
              </div>
              {canChangeStatus(selectedAction) && (
                <div className="space-y-2">
                  <p className="font-medium">
                    {t(
                      canManageActions
                        ? "État d'avancement"
                        : "Mettre à jour mon avancement"
                    )}
                  </p>
                  <Select
                    value={selectedAction.status}
                    disabled={busy}
                    onValueChange={(value) =>
                      changeStatus(selectedAction, value as ActionDto["status"])
                    }
                  >
                    <SelectTrigger aria-label={t("État d'avancement")}>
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
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleteTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Confirmer la suppression ?")}</DialogTitle>
            <DialogDescription>
              {t("Supprimer l'action « {title} » ?", {
                title: deleteTarget?.title ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setDeleteTarget(null)}
            >
              {t("Annuler")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={confirmDelete}
            >
              {t("Supprimer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
