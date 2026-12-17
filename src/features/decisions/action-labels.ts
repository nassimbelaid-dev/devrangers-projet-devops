import type { ActionDto, DecisionDto } from "@/lib/api/actions"
import type { ActionPriority, ActionStatus, DecisionStatus } from "./types"

export const actionStatusLabels: Record<ActionDto["status"], ActionStatus> = {
  TODO: "À faire",
  IN_PROGRESS: "En cours",
  DONE: "Terminée",
}

export const actionPriorityLabels: Record<
  ActionDto["priority"],
  ActionPriority
> = {
  LOW: "Basse",
  NORMAL: "Normale",
  HIGH: "Haute",
}

export const decisionStatusLabels: Record<
  DecisionDto["status"],
  DecisionStatus
> = {
  PENDING: "En attente",
  ADOPTED: "Adoptée",
  REJECTED: "Rejetée",
}

export const actionStatuses = Object.keys(
  actionStatusLabels
) as ActionDto["status"][]
export const actionPriorities = Object.keys(
  actionPriorityLabels
) as ActionDto["priority"][]
