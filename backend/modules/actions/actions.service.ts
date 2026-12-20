import { randomUUID } from "node:crypto"

import type { ActionStatus, NotificationKind } from "@/generated/prisma/client"
import type { DbClient, Tx } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type {
  ActionDto,
  CreateActionInput,
  KanbanColumnDto,
  ListActionsQuery,
  MoveActionInput,
  UpdateActionInput,
} from "./actions.dto"
import type { ActionRow } from "./actions.repository"

import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { AppError, Errors } from "../../shared/errors"
import { record } from "../audit/audit.service"
import { revalidateActor } from "../auth/auth.service"
import { requireCapability } from "../auth/permissions"
import {
  findVisibleDecisionsForActions,
  toAdoptedDecisionContractDto,
} from "../deliberations/decisions.repository"
import { fromCivilDate, toCivilDate } from "../meetings/meetings.repository"
import {
  ACTION_STATUSES,
  KANBAN_COLUMN_LIMIT,
  isActionOverdue,
} from "./actions.dto"
import {
  deleteActionRecord,
  emitActionNotices,
  findActionPage,
  findActiveAssigneeAccounts,
  findAssignee,
  findColumnRanks,
  findOfficialMinutesSnapshots,
  findVisibleAction,
  findVisibleColumn,
  insertAction,
  updateActionRecord,
  writeColumnRanks,
} from "./actions.repository"
import { readMinutesActionIds } from "./minutes-action-ids"

async function projectActions(db: DbClient, actor: Actor, rows: ActionRow[]) {
  const decisionIds = [
    ...new Set(
      rows.flatMap(({ decisionId }) => (decisionId ? [decisionId] : []))
    ),
  ]
  const decisions = decisionIds.length
    ? await findVisibleDecisionsForActions(db, actor, decisionIds)
    : []
  const decisionById = new Map(
    decisions.map((row) => [row.id, toAdoptedDecisionContractDto(row)])
  )
  const now = new Date()

  return rows.map(({ decisionId, dueDate, ...card }): ActionDto => {
    const date = toCivilDate(dueDate)
    return {
      ...card,
      decision: decisionId ? (decisionById.get(decisionId) ?? null) : null,
      dueDate: date,
      overdue: isActionOverdue(card.status, date, now),
    }
  })
}

async function requireVisibleAction(db: DbClient, actor: Actor, id: string) {
  const action = await findVisibleAction(db, actor, id)
  if (!action) throw Errors.notFound("Action introuvable.")
  return action
}

export function listActions(actor: Actor, query: ListActionsQuery) {
  return readDb.$transaction(
    async (tx) => {
      const { rows, total } = await findActionPage(tx, actor, query)
      return {
        data: await projectActions(tx, actor, rows),
        page: { number: query.page, size: query.pageSize, total },
      }
    },
    { isolationLevel: "RepeatableRead" }
  )
}

export function getAction(actor: Actor, id: string) {
  return readDb.$transaction(
    async (tx) => {
      const action = await requireVisibleAction(tx, actor, id)
      const [card] = await projectActions(tx, actor, [action])
      return card
    },
    { isolationLevel: "RepeatableRead" }
  )
}

export function getActionKanban(actor: Actor) {
  return readDb.$transaction(
    async (tx) => {
      const columns = await Promise.all(
        ACTION_STATUSES.map(async (status) => {
          const rows = await findVisibleColumn(
            tx,
            actor,
            status,
            KANBAN_COLUMN_LIMIT + 1
          )
          return {
            status,
            complete: rows.length <= KANBAN_COLUMN_LIMIT,
            rows: rows.slice(0, KANBAN_COLUMN_LIMIT),
          }
        })
      )
      const cards = await projectActions(
        tx,
        actor,
        columns.flatMap(({ rows }) => rows)
      )
      let offset = 0
      return {
        columnLimit: KANBAN_COLUMN_LIMIT,
        columns: columns.map(({ status, rows, complete }): KanbanColumnDto => {
          const column = {
            status,
            complete,
            cards: cards.slice(offset, offset + rows.length),
          }
          offset += rows.length
          return column
        }),
      }
    },
    { isolationLevel: "RepeatableRead" }
  )
}

async function validateReferences(
  tx: Tx,
  actor: Actor,
  assigneeId: string,
  decisionId: string | null,
  dueDate: string
) {
  if (!(await findAssignee(tx, assigneeId)))
    throw Errors.notFound("Membre responsable introuvable.")
  if (decisionId === null) return
  const [decision] = await findVisibleDecisionsForActions(tx, actor, [
    decisionId,
  ])
  if (!decision) throw Errors.notFound("Décision introuvable.")
  const adopted = toAdoptedDecisionContractDto(decision)
  if (!adopted) {
    throw new AppError(
      422,
      "ACTION_DECISION_NOT_ADOPTED",
      "La décision liée doit être adoptée."
    )
  }
  if (dueDate < adopted.decisionDate) {
    throw new AppError(
      422,
      "ACTION_DUE_BEFORE_DECISION",
      "L’échéance précède la date de la décision."
    )
  }
}

async function notifyAssignees(
  tx: Tx,
  actor: Actor,
  action: ActionRow,
  occurrence: string,
  previous?: ActionRow
) {
  const previousId = previous?.assignee.id
  const currentId = action.assignee.id
  let kind: NotificationKind
  let memberIds = [currentId]

  if (previousId && previousId !== currentId) {
    kind = "ACTION_REATTRIBUEE"
    memberIds = [previousId, currentId]
  } else if (action.status === "DONE") {
    return
  } else if (!previous) {
    kind = "ACTION_ATTRIBUEE"
  } else if (toCivilDate(previous.dueDate) !== toCivilDate(action.dueDate)) {
    kind = "ACTION_ECHEANCE_MODIFIEE"
  } else {
    return
  }

  const recipients = await findActiveAssigneeAccounts(tx, memberIds)
  await emitActionNotices(
    tx,
    recipients.map(({ id, memberId }) => {
      const formerAssignee = memberId !== currentId
      const title = formerAssignee
        ? "Une action a été réattribuée"
        : action.title
      const message = formerAssignee
        ? "Vous n’êtes plus responsable de cette action."
        : `Échéance : ${toCivilDate(action.dueDate)}.`
      return {
        recipientAccountId: id,
        senderAccountId: formerAssignee ? null : actor.accountId,
        kind,
        category: "ACTIONS",
        title,
        preview: message,
        detail: message,
        context: "Suivi des actions",
        targetType: formerAssignee ? null : "ACTION",
        targetId: formerAssignee ? null : action.id,
        dedupeKey: `action:${occurrence}:${kind}`,
      }
    })
  )
}

export function sendActionReminder(actor: Actor, id: string) {
  const occurrence = randomUUID()
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    requireCapability(current, "actions.manage")
    const action = await requireVisibleAction(tx, current, id)
    const dueDate = toCivilDate(action.dueDate)

    if (
      action.status === "DONE" ||
      isActionOverdue(action.status, dueDate, new Date())
    ) {
      throw new AppError(
        409,
        "ACTION_REMINDER_NOT_ALLOWED",
        "Le rappel est réservé aux actions non terminées dont l’échéance n’est pas dépassée."
      )
    }

    const recipients = await findActiveAssigneeAccounts(tx, [
      action.assignee.id,
    ])
    if (recipients.length === 0) {
      throw new AppError(
        409,
        "NO_ACTIVE_ACTION_REMINDER_RECIPIENT",
        "Le responsable de l’action ne dispose pas d’un compte actif pour recevoir le rappel."
      )
    }

    const message = `Échéance : ${dueDate}.`
    await emitActionNotices(
      tx,
      recipients.map(({ id: recipientAccountId }) => ({
        recipientAccountId,
        senderAccountId: current.accountId,
        senderName:
          `${current.firstName} ${current.lastName}`.trim() || current.email,
        kind: "RAPPEL_ACTION",
        category: "ACTIONS",
        title: `Rappel d’action : ${action.title}`,
        preview: message,
        detail: message,
        context: "Suivi des actions",
        targetType: "ACTION",
        targetId: id,
        dedupeKey: `action:${id}:manual-reminder:${occurrence}`,
      }))
    )

    await record(tx, {
      actorAccountId: current.accountId,
      operation: "ACTION_REMINDER_SENT",
      entityType: "ACTION",
      entityId: id,
      details: { dueDate, recipientCount: recipients.length },
    })
  })
}

export function createAction(actor: Actor, input: CreateActionInput) {
  const occurrence = randomUUID()
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    requireCapability(current, "actions.manage")
    const { dueDate, decisionId = null, status = "TODO", ...fields } = input
    await validateReferences(
      tx,
      current,
      fields.assigneeMemberId,
      decisionId,
      dueDate
    )
    const column = await findColumnRanks(tx, status)
    await writeColumnRanks(tx, column)
    const action = await insertAction(tx, {
      ...fields,
      dueDate: fromCivilDate(dueDate),
      decisionId,
      status,
      sortOrder: column.length,
    })
    await record(tx, {
      actorAccountId: current.accountId,
      operation: "ACTION_CREATED",
      entityType: "action",
      entityId: action.id,
      details: {
        assigneeMemberId: action.assignee.id,
        decisionId,
        dueDate,
        status,
      },
    })
    await notifyAssignees(tx, current, action, occurrence)
    const [card] = await projectActions(tx, current, [action])
    return card
  })
}

export function updateAction(
  actor: Actor,
  id: string,
  input: UpdateActionInput
) {
  const occurrence = randomUUID()
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    const previous = await requireVisibleAction(tx, current, id)
    requireCapability(current, "actions.manage")
    const before = {
      title: previous.title,
      description: previous.description,
      priority: previous.priority,
      assigneeMemberId: previous.assignee.id,
      decisionId: previous.decisionId,
      dueDate: toCivilDate(previous.dueDate),
    }
    const after = { ...before, ...input }
    await validateReferences(
      tx,
      current,
      after.assigneeMemberId,
      after.decisionId,
      after.dueDate
    )

    const changedFields = (
      Object.keys(before) as (keyof typeof before)[]
    ).filter((key) => before[key] !== after[key])
    let action = previous
    if (changedFields.length > 0) {
      action = await updateActionRecord(tx, id, {
        ...after,
        dueDate: fromCivilDate(after.dueDate),
      })
      await record(tx, {
        actorAccountId: current.accountId,
        operation:
          before.assigneeMemberId === after.assigneeMemberId
            ? "ACTION_UPDATED"
            : "ACTION_REASSIGNED",
        entityType: "action",
        entityId: id,
        details: {
          changedFields,
          previousAssigneeMemberId: before.assigneeMemberId,
          assigneeMemberId: after.assigneeMemberId,
          previousDueDate: before.dueDate,
          dueDate: after.dueDate,
          decisionId: after.decisionId,
        },
      })
      await notifyAssignees(tx, current, action, occurrence, previous)
    }
    const [card] = await projectActions(tx, current, [action])
    return card
  })
}

async function applyMove(
  tx: Tx,
  previous: ActionRow,
  status: ActionStatus,
  position?: number
) {
  const target = (await findColumnRanks(tx, status)).filter(
    ({ id }) => id !== previous.id
  )
  const rank = position ?? target.length
  if (rank > target.length) {
    throw new AppError(
      409,
      "ACTION_ORDER_CONFLICT",
      "La position n’est plus disponible dans la colonne cible."
    )
  }
  // La carte changera de statut et de rang ensemble après le reclassement des autres cartes.
  target.splice(rank, 0, { id: previous.id, sortOrder: rank })
  if (previous.status !== status) {
    const source = (await findColumnRanks(tx, previous.status)).filter(
      ({ id }) => id !== previous.id
    )
    await writeColumnRanks(tx, source)
  }
  await writeColumnRanks(tx, target)
  return updateActionRecord(tx, previous.id, { status, sortOrder: rank })
}

function changeActionColumn(
  actor: Actor,
  id: string,
  status: ActionStatus,
  position?: number
) {
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    const previous = await requireVisibleAction(tx, current, id)
    const isMove = position !== undefined
    requireCapability(
      current,
      isMove ? "actions.manage" : "actions.updateOwnStatus"
    )
    let action = previous
    if (isMove || previous.status !== status) {
      action = await applyMove(tx, previous, status, position)
      await record(tx, {
        actorAccountId: current.accountId,
        operation: isMove ? "ACTION_MOVED" : "ACTION_STATUS_CHANGED",
        entityType: "action",
        entityId: id,
        details: {
          previousStatus: previous.status,
          previousSortOrder: previous.sortOrder,
          status: action.status,
          sortOrder: action.sortOrder,
        },
      })
    }
    const [card] = await projectActions(tx, current, [action])
    return card
  })
}

export function updateActionStatus(
  actor: Actor,
  id: string,
  status: ActionStatus
) {
  return changeActionColumn(actor, id, status)
}

export async function moveAction(
  actor: Actor,
  id: string,
  input: MoveActionInput
) {
  return changeActionColumn(actor, id, input.status, input.position)
}

export function deleteAction(actor: Actor, id: string) {
  return runInCommitteeTransaction(async (tx) => {
    const current = await revalidateActor(tx, actor)
    const action = await requireVisibleAction(tx, current, id)
    requireCapability(current, "actions.manage")
    const unresolvedSnapshots = []
    for (const pv of await findOfficialMinutesSnapshots(tx)) {
      const capture = readMinutesActionIds(
        pv.snapshotVersion,
        pv.officialSnapshot
      )
      if (capture.ids.has(action.id)) {
        throw new AppError(
          409,
          "ACTION_PROTECTED_BY_MINUTES",
          "L’action figure dans un PV signé ou archivé."
        )
      }
      if (!capture.complete)
        unresolvedSnapshots.push({ id: pv.id, version: pv.snapshotVersion })
    }
    if (unresolvedSnapshots.length > 0) {
      console.warn(
        JSON.stringify({
          event: "action_minutes_snapshot_unresolved",
          snapshots: unresolvedSnapshots,
        })
      )
      throw new AppError(
        409,
        "ACTION_MINUTES_SNAPSHOT_UNRESOLVED",
        "Une capture de PV doit être vérifiée avant la suppression."
      )
    }
    const column = (await findColumnRanks(tx, action.status)).filter(
      (row) => row.id !== id
    )
    await deleteActionRecord(tx, id)
    await writeColumnRanks(tx, column)
    await record(tx, {
      actorAccountId: current.accountId,
      operation: "ACTION_DELETED",
      entityType: "action",
      entityId: id,
      details: { status: action.status, sortOrder: action.sortOrder },
    })
  })
}
