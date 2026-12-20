"use client"

import { useCallback, useDeferredValue, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { civilDate, statusLabels } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"
import { toast } from "sonner"
import {
  Archive,
  Bell,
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
import type { DecisionDto } from "@/lib/api/decisions"
import type { AuthUser } from "@/lib/auth/permissions"
import type { LucideIcon } from "lucide-react"
import type { BoardView } from "./types"

import {
  createAction,
  deleteAction,
  getAction,
  getActionKanban,
  listActionAssignees,
  listActionDecisions,
  listAllActions,
  moveActionCard,
  sendActionReminder,
  updateAction,
  updateActionStatus,
} from "@/lib/api/actions"
import { archiveDecision } from "@/lib/api/archives"
import { getDecision, listDecisions } from "@/lib/api/decisions"
import { listMeetings } from "@/lib/api/meetings"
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
} from "./action-labels"
import { ActionsKanban } from "./actions-kanban"
import { ConnectedBallot } from "./connected-ballot"
import { DecisionBadge, decisionLabels } from "./decision-badge"
import { DecisionForm } from "./decision-form"
import { formatDate } from "./utils"

const decisionFilters = ["all", "PENDING", "ADOPTED", "REJECTED"] as const

type ActionList = ReturnType<typeof useApiQuery<ActionDto[]>>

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
  const { user } = useAuth()
  if (!user) return null
  return (
    <DecisionsActions
      key={JSON.stringify([user.id, user.role, user.member?.id])}
      user={user}
    />
  )
}

function DecisionsActions({ user }: { user: AuthUser }) {
  const t = useUiText()
  const searchParams = useSearchParams()
  const detailActionId = searchParams.get("action")
  const detailDecisionId = detailActionId ? null : searchParams.get("decision")
  const newDecision =
    !detailActionId &&
    !detailDecisionId &&
    searchParams.get("newDecision") === "1"
  const meetingId = searchParams.get("meeting") ?? undefined
  const requestedView = searchParams.get("view")
  const view: BoardView =
    meetingId ||
    detailDecisionId ||
    newDecision ||
    requestedView === "decisions"
      ? "decisions"
      : requestedView === "list"
        ? "list"
        : "kanban"
  const canCreateDecision = hasPermission(user, "decisions", "create")
  const canManageActions = hasPermission(user, "actions", "create")
  const memberId = user.member?.id
  const isAssignedMember = user.role === "member" && Boolean(memberId)
  const canChangeStatus = (card: ActionDto) =>
    hasPermission(user, "actions", "edit") &&
    (canManageActions || (isAssignedMember && card.assignee.id === memberId))
  const [revision, setRevision] = useState(0)
  const [decisionRevision, setDecisionRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [operationIssue, setOperationIssue] = useState<{
    cause: unknown
  } | null>(null)
  const [search, setSearch] = useState("")
  const [priorityFilter, setPriorityFilter] = useState<
    ActionDto["priority"] | "all"
  >("all")
  const [decisionFilter, setDecisionFilter] =
    useState<(typeof decisionFilters)[number]>("all")
  const [form, setForm] = useState<{
    initial: ActionDto | null
    status: ActionDto["status"]
    decisionId: string | null
  } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ActionDto | null>(null)

  const list = useApiQuery(listAllActions, revision)
  const board = useApiQuery(getActionKanban, revision)
  const loadAdopted = useCallback(
    (signal: AbortSignal) =>
      listDecisions({ status: "ADOPTED", pageSize: 1 }, signal),
    []
  )
  const loadLiveMeetings = useCallback(
    (signal: AbortSignal) =>
      canCreateDecision
        ? listMeetings({ status: "IN_PROGRESS", pageSize: 1 }, signal)
        : Promise.resolve(null),
    [canCreateDecision]
  )
  const adopted = useApiQuery(loadAdopted, decisionRevision)
  const liveMeetings = useApiQuery(loadLiveMeetings)
  const hasLiveMeeting =
    liveMeetings.status === "ready" && Boolean(liveMeetings.data?.page.total)

  const formOpen = Boolean(form)
  const loadActionDecisions = useCallback(
    (signal: AbortSignal) =>
      formOpen ? listActionDecisions(signal, true) : Promise.resolve([]),
    [formOpen]
  )
  const decisionLookup = useApiQuery(loadActionDecisions, decisionRevision)
  const loadMembers = useCallback(
    (signal: AbortSignal) =>
      formOpen ? listActionAssignees(signal) : Promise.resolve([]),
    [formOpen]
  )
  const memberQuery = useApiQuery(loadMembers)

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
  const formDecisions =
    decisionLookup.status === "ready" ? decisionLookup.data : []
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

  function setLocation(
    nextView: BoardView,
    selection?: { action: string } | { decision: string } | "newDecision",
    clearMeeting = false
  ) {
    const url = new URL(window.location.href)
    if (nextView === "kanban") url.searchParams.delete("view")
    else url.searchParams.set("view", nextView)
    if (clearMeeting) url.searchParams.delete("meeting")
    url.searchParams.delete("action")
    url.searchParams.delete("decision")
    url.searchParams.delete("newDecision")
    if (selection === "newDecision") url.searchParams.set("newDecision", "1")
    else if (selection && "action" in selection)
      url.searchParams.set("action", selection.action)
    else if (selection) url.searchParams.set("decision", selection.decision)
    window.history.replaceState(null, "", url)
  }

  function showAction(id: string) {
    setLocation(view, { action: id })
  }

  function refreshDecisions() {
    setDecisionRevision((value) => value + 1)
  }

  function openActionForm(
    initial: ActionDto | null = null,
    status: ActionDto["status"] = "TODO",
    linkedId: string | null = null
  ) {
    if (!canManageActions || busy) return
    setLocation(view)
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
    setSearch("")
    setPriorityFilter("all")
    setDecisionFilter("all")
    setLocation(next, undefined, true)
  }

  function changeStatus(card: ActionDto, status: ActionDto["status"]) {
    if (!canChangeStatus(card) || card.status === status) return
    void mutate(() => updateActionStatus(card.id, status)).catch(
      (cause: unknown) => setOperationIssue({ cause })
    )
  }

  async function remindAssignee(card: ActionDto) {
    if (
      pending.current ||
      !window.confirm(
        t("Envoyer un rappel à {name} ?", { name: card.assignee.fullName })
      )
    )
      return
    try {
      await mutate(() => sendActionReminder(card.id))
      toast.success(t("Le rappel a été envoyé au responsable de l’action."))
    } catch (cause) {
      setOperationIssue({ cause })
    }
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
      if (detailActionId === deleteTarget.id) setLocation(view)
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
    if (decisionLookup.status === "error")
      return (
        <ApiFeedback
          error={decisionLookup.error}
          retry={decisionLookup.retry}
        />
      )
    if (decisionLookup.status === "loading")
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
            {t("Consultez les décisions du comité et suivez les actions.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreateDecision && hasLiveMeeting && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setLocation("decisions", "newDecision")}
            >
              <Plus className="mr-2 size-4" /> {t("Nouvelle décision")}
            </Button>
          )}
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
          value={adopted.status === "ready" ? adopted.data.page.total : "—"}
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

      {adopted.status === "error" && (
        <ApiFeedback error={adopted.error} retry={adopted.retry} />
      )}
      {liveMeetings.status === "error" && (
        <ApiFeedback error={liveMeetings.error} retry={liveMeetings.retry} />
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
                  onDetails={showAction}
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
                            onClick={() => showAction(action.id)}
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
            <DecisionsWithActionsTable
              key={JSON.stringify([meetingId, decisionFilter, search])}
              meetingId={meetingId}
              status={decisionFilter === "all" ? undefined : decisionFilter}
              search={search}
              revision={decisionRevision}
              actions={list}
              view={(id) => setLocation("decisions", { decision: id })}
            />
          </>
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
            memberQuery.status !== "ready" || decisionLookup.status !== "ready"
          }
          lookupFeedback={lookupFeedback()}
          onOpenChange={(open) => {
            if (!open) setForm(null)
          }}
          onSave={saveAction}
        />
      )}

      {newDecision && canCreateDecision && (
        <DecisionForm
          key={meetingId}
          initialMeetingId={meetingId}
          close={() => setLocation("decisions")}
          saved={(decision) => {
            setDecisionFilter("all")
            setSearch("")
            refreshDecisions()
            setLocation("decisions", { decision: decision.id })
          }}
        />
      )}
      {detailDecisionId && (
        <DecisionWithActionsDetails
          key={detailDecisionId}
          id={detailDecisionId}
          revision={decisionRevision}
          onChanged={refreshDecisions}
          canArchive={hasPermission(user, "minutes", "archive")}
          close={() => setLocation("decisions")}
          actions={list}
          showAction={showAction}
          addAction={
            canManageActions && !busy
              ? (id) => openActionForm(null, "TODO", id)
              : undefined
          }
        />
      )}

      <Dialog
        open={Boolean(detailActionId)}
        onOpenChange={(open) => {
          if (!open) setLocation(view)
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
            <Button variant="outline" onClick={() => setLocation(view)}>
              {t("Fermer")}
            </Button>
            {canManageActions &&
              selectedAction &&
              selectedAction.status !== "DONE" &&
              !selectedAction.overdue && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void remindAssignee(selectedAction)}
                >
                  <Bell className="size-4" /> {t("Envoyer un rappel")}
                </Button>
              )}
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

function DecisionsWithActionsTable({
  meetingId,
  status,
  search,
  revision,
  actions,
  view,
}: {
  meetingId?: string
  status?: DecisionDto["status"]
  search: string
  revision: number
  actions: ActionList
  view: (id: string) => void
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const [page, setPage] = useState(1)
  const q = useDeferredValue(search.trim())
  const load = useCallback(
    (signal: AbortSignal) =>
      listDecisions({ meetingId, status, q, page }, signal),
    [meetingId, status, q, page]
  )
  const query = useApiQuery(load, revision)
  if (query.status === "error")
    return (
      <div className="p-4">
        <ApiFeedback error={query.error} retry={query.retry} />
      </div>
    )
  if (query.status === "loading")
    return (
      <p role="status" className="p-4 text-sm">
        {t("Chargement…")}
      </p>
    )
  const { data, page: pagination } = query.data
  const actionCounts = new Map<string, number>()
  if (actions.status === "ready") {
    for (const action of actions.data) {
      if (action.decision) {
        const { id } = action.decision
        actionCounts.set(id, (actionCounts.get(id) ?? 0) + 1)
      }
    }
  }

  return (
    <div>
      {actions.status === "error" && (
        <ApiFeedback error={actions.error} retry={actions.retry} />
      )}
      <Table>
        <TableHeader>
          <TableRow>
            {[
              "Référence",
              "Décision",
              "Réunion",
              "Date",
              "Actions liées",
              "Statut",
              "Actions",
            ].map((header) => (
              <TableHead key={header}>{t(header)}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {!data.length && (
            <TableRow>
              <TableCell
                colSpan={7}
                className="py-12 text-center text-muted-foreground"
              >
                {t("Aucune décision trouvée.")}
              </TableCell>
            </TableRow>
          )}
          {data.map((decision) => (
            <TableRow key={decision.id}>
              <TableCell className="whitespace-nowrap font-mono text-xs">
                {decision.reference}
              </TableCell>
              <TableCell className="min-w-44 font-medium">
                {decision.title}
              </TableCell>
              <TableCell className="min-w-36 text-sm">
                <Link
                  className="underline"
                  href={`/${lang}/meetings?meeting=${decision.meetingId}`}
                >
                  {decision.meetingTitle}
                </Link>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {civilDate(decision.decisionDate, lang)}
              </TableCell>
              <TableCell>
                {actions.status === "ready"
                  ? (actionCounts.get(decision.id) ?? 0)
                  : "—"}
              </TableCell>
              <TableCell>
                <DecisionBadge decision={decision} />
              </TableCell>
              <TableCell>
                <Button
                  size="icon"
                  type="button"
                  variant="ghost"
                  aria-label={t("Voir la décision")}
                  onClick={() => view(decision.id)}
                >
                  <Eye className="size-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap justify-between gap-2 p-4 text-xs text-muted-foreground">
        <p>
          {t("{count} décision(s) affichée(s) sur {total}.", {
            count: data.length,
            total: pagination.total,
          })}
        </p>
        {(page > 1 || pagination.total > pagination.size) && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              {t("Précédent")}
            </Button>
            <span>
              {t("Page {page} sur {total}", {
                page,
                total: Math.max(
                  1,
                  Math.ceil(pagination.total / pagination.size)
                ),
              })}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page * pagination.size >= pagination.total}
              onClick={() => setPage(page + 1)}
            >
              {t("Suivant")}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

function DecisionWithActionsDetails({
  id,
  revision,
  onChanged,
  close,
  actions,
  showAction,
  addAction,
  canArchive,
}: {
  id: string
  revision: number
  onChanged: () => void
  close: () => void
  actions: ActionList
  showAction: (id: string) => void
  addAction?: (id: string) => void
  canArchive: boolean
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const load = useCallback(
    (signal: AbortSignal) => getDecision(id, signal),
    [id]
  )
  const query = useApiQuery(load, revision)
  const decision = query.status === "ready" ? query.data : null
  const [archiveError, setArchiveError] = useState<{ cause: unknown }>()
  const [archiving, setArchiving] = useState(false)
  const pendingArchive = useRef(false)
  const eligibleArchive =
    canArchive &&
    decision &&
    !decision.archivedAt &&
    decision.status !== "PENDING" &&
    (decision.meetingStatus === "CLOSED" ||
      decision.meetingStatus === "MINUTES_SIGNED")

  async function archive() {
    if (
      pendingArchive.current ||
      !eligibleArchive ||
      !window.confirm(t("Archiver définitivement cette décision ?"))
    )
      return
    pendingArchive.current = true
    setArchiving(true)
    setArchiveError(undefined)
    try {
      await archiveDecision(id)
      onChanged()
    } catch (cause) {
      setArchiveError({ cause })
    } finally {
      pendingArchive.current = false
      setArchiving(false)
    }
  }
  const linkedActions =
    decision && actions.status === "ready"
      ? actions.data.filter((action) => action.decision?.id === decision.id)
      : []
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="break-words">
            {decision
              ? `${decision.reference} · ${decision.title}`
              : t("Décision")}
          </DialogTitle>
          <DialogDescription>
            {t("Délibération, provenance et résultat du scrutin.")}
          </DialogDescription>
        </DialogHeader>
        {query.status === "loading" && <p role="status">{t("Chargement…")}</p>}
        {query.status === "error" && (
          <ApiFeedback error={query.error} retry={query.retry} />
        )}
        {decision && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <DecisionBadge decision={decision} />
              <span className="text-muted-foreground">
                {civilDate(decision.decisionDate, lang)}
              </span>
              {decision.finalSource === "HISTORICAL_IMPORT" && (
                <span className="text-muted-foreground">
                  {t("Reprise historique")}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link
                className="break-words text-primary underline"
                href={`/${lang}/meetings?meeting=${decision.meetingId}`}
              >
                {decision.meetingTitle}
              </Link>
              <span className="text-muted-foreground">
                · {t(statusLabels[decision.meetingStatus])}
              </span>
              {decision.agendaProposalId && (
                <Link
                  className="text-primary underline"
                  href={`/${lang}/agenda?meeting=${decision.meetingId}&proposal=${decision.agendaProposalId}`}
                >
                  {t("Voir le point d’ordre du jour")}
                </Link>
              )}
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold">{t("Description")}</h3>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {decision.description || t("Aucune description.")}
              </p>
            </div>
            {decision.blockedReason && (
              <p className="text-sm text-muted-foreground">
                {t(
                  "Sans quorum, la décision reste en attente et aucun second scrutin ne peut être ouvert."
                )}
              </p>
            )}
            <ConnectedBallot
              decision={decision}
              onChanged={onChanged}
              showVotesLink
            />
            <div className="space-y-2 border-t pt-4 text-sm">
              <h3 className="font-semibold">
                {t("Actions de suivi")} (
                {actions.status === "ready" ? linkedActions.length : "—"})
              </h3>
              {actions.status === "loading" && (
                <p role="status">{t("Chargement…")}</p>
              )}
              {actions.status === "error" && (
                <ApiFeedback error={actions.error} retry={actions.retry} />
              )}
              {actions.status === "ready" && linkedActions.length === 0 && (
                <p className="text-muted-foreground">
                  {t("Aucune action associée.")}
                </p>
              )}
              {linkedActions.map((action) => (
                <div
                  key={action.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      className="break-words text-start font-medium text-primary underline"
                      onClick={() => showAction(action.id)}
                    >
                      {action.title}
                    </button>
                    <p className="text-xs text-muted-foreground">
                      {action.assignee.fullName} ·{" "}
                      {civilDate(action.dueDate, lang)}
                    </p>
                  </div>
                  {actionBadge(action.status, t)}
                </div>
              ))}
            </div>
          </>
        )}
        {archiveError && <ApiFeedback error={archiveError.cause} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t("Fermer")}
          </Button>
          {eligibleArchive && (
            <Button
              type="button"
              disabled={archiving}
              onClick={() => void archive()}
            >
              <Archive className="mr-2 size-4" /> {t("Archiver la décision")}
            </Button>
          )}
          {decision?.status === "ADOPTED" && addAction && (
            <Button type="button" onClick={() => addAction(decision.id)}>
              <Plus className="mr-2 size-4" /> {t("Ajouter une action")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
