"use client"

import { useUiText } from "@/features/ui-text"
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd"
import { CalendarDays, Eye, GripVertical, Plus, UserRound } from "lucide-react"

import type { ActionDto, KanbanColumnDto } from "@/lib/api/actions"
import type { DropResult } from "@hello-pangea/dnd"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { actionPriorityLabels, actionStatusLabels } from "./action-labels"
import { formatDate } from "./utils"

interface ActionsKanbanProps {
  columns: KanbanColumnDto[]
  columnLimit: number
  onMove: (
    card: ActionDto,
    status: ActionDto["status"],
    position: number
  ) => void
  onAdd: (status: ActionDto["status"]) => void
  onDetails: (id: string) => void
  canAdd: boolean
  canDrag: boolean
  filtered: boolean
  busy: boolean
}

const borderColors: Record<ActionDto["status"], string> = {
  TODO: "border-t-slate-400",
  IN_PROGRESS: "border-t-sky-500",
  DONE: "border-t-emerald-500",
}

export function ActionsKanban({
  columns,
  columnLimit,
  onMove,
  onAdd,
  onDetails,
  canAdd,
  canDrag,
  filtered,
  busy,
}: ActionsKanbanProps) {
  const t = useUiText()
  const dragEnabled = canDrag && !filtered && !busy

  function handleDrop(result: DropResult) {
    if (!dragEnabled || !result.destination) return
    const source = columns.find(
      (column) => column.status === result.source.droppableId
    )
    const dest = columns.find(
      (column) => column.status === result.destination?.droppableId
    )
    if (!source?.complete || !dest?.complete) return
    if (
      source.status === dest.status &&
      result.source.index === result.destination.index
    )
      return
    const moved = source.cards[result.source.index]
    if (moved?.id !== result.draggableId) return
    onMove(moved, dest.status, result.destination.index)
  }

  return (
    <div className="overflow-x-auto pb-3">
      <DragDropContext onDragEnd={handleDrop}>
        <div className="flex min-w-max items-start gap-4 p-1">
          {columns.map((column) => (
            <section
              key={column.status}
              className={`w-[310px] shrink-0 rounded-xl border border-t-4 bg-muted/35 ${borderColors[column.status]}`}
            >
              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold">
                    {t(actionStatusLabels[column.status])}
                  </h3>
                  <Badge variant="secondary">
                    {column.cards.length}
                    {!filtered && !column.complete ? "+" : ""}
                  </Badge>
                </div>
                {canAdd && (
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={busy}
                    aria-label={t("Ajouter dans {status}", {
                      status: t(actionStatusLabels[column.status]),
                    })}
                    onClick={() => onAdd(column.status)}
                  >
                    <Plus className="size-4" />
                  </Button>
                )}
              </div>
              {!column.complete && (
                <p className="px-4 pb-3 text-xs text-muted-foreground">
                  {t(
                    "Colonne limitée à {count} cartes. Consultez la liste pour voir toutes les actions.",
                    { count: columnLimit }
                  )}
                </p>
              )}
              <Droppable
                droppableId={column.status}
                type="action"
                isDropDisabled={!dragEnabled || !column.complete}
              >
                {(dropProvided, snapshot) => (
                  <div
                    ref={dropProvided.innerRef}
                    {...dropProvided.droppableProps}
                    className={`min-h-44 space-y-3 px-3 pb-3 transition-colors ${snapshot.isDraggingOver ? "bg-primary/5" : ""}`}
                  >
                    {column.cards.map((task, index) => {
                      return (
                        <Draggable
                          key={task.id}
                          draggableId={task.id}
                          index={index}
                          isDragDisabled={!dragEnabled || !column.complete}
                        >
                          {(dragProvided, dragSnapshot) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              style={dragProvided.draggableProps.style}
                            >
                              <Card
                                className={`space-y-3 p-4 ${dragSnapshot.isDragging ? "shadow-lg ring-2 ring-primary/20" : "shadow-sm"}`}
                              >
                                <div className="flex items-start gap-2">
                                  {dragProvided.dragHandleProps && (
                                    <span
                                      {...dragProvided.dragHandleProps}
                                      aria-label={t("Déplacer {title}", {
                                        title: task.title,
                                      })}
                                      className="mt-0.5 cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing"
                                    >
                                      <GripVertical className="size-4" />
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    className="min-w-0 flex-1 text-left text-sm font-semibold leading-5 hover:underline"
                                    onClick={() => onDetails(task.id)}
                                  >
                                    {task.title}
                                  </button>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="size-7 shrink-0"
                                    aria-label={t("Détails de {title}", {
                                      title: task.title,
                                    })}
                                    onClick={() => onDetails(task.id)}
                                  >
                                    <Eye className="size-4" />
                                  </Button>
                                </div>
                                {task.description && (
                                  <p className="line-clamp-2 text-xs text-muted-foreground">
                                    {task.description}
                                  </p>
                                )}
                                <div className="flex flex-wrap gap-1.5">
                                  <Badge
                                    variant={
                                      task.priority === "HIGH"
                                        ? "destructive"
                                        : "outline"
                                    }
                                  >
                                    {t(actionPriorityLabels[task.priority])}
                                  </Badge>
                                  {task.decision && (
                                    <Badge variant="secondary">
                                      {task.decision.reference}
                                    </Badge>
                                  )}
                                </div>
                                <div className="space-y-1.5 border-t pt-3 text-xs text-muted-foreground">
                                  <div className="flex items-center gap-2">
                                    <UserRound className="size-3.5" />
                                    <span className="truncate">
                                      {task.assignee.fullName}
                                    </span>
                                  </div>
                                  <div
                                    className={`flex items-center gap-2 ${task.overdue ? "font-medium text-destructive" : ""}`}
                                  >
                                    <CalendarDays className="size-3.5" />
                                    {formatDate(task.dueDate)}{" "}
                                    {task.overdue ? `· ${t("En retard")}` : ""}
                                  </div>
                                </div>
                              </Card>
                            </div>
                          )}
                        </Draggable>
                      )
                    })}
                    {dropProvided.placeholder}
                    {column.cards.length === 0 && (
                      <p className="py-10 text-center text-xs text-muted-foreground">
                        {t(
                          dragEnabled && column.complete
                            ? "Glisse une action ici"
                            : "Aucune action trouvée."
                        )}
                      </p>
                    )}
                  </div>
                )}
              </Droppable>
            </section>
          ))}
        </div>
      </DragDropContext>
      {canDrag && (
        <p className="px-2 pt-2 text-xs text-muted-foreground">
          {t(
            filtered
              ? "Effacez les filtres pour déplacer les cartes."
              : "Saisis les cartes par la poignée pour les déplacer."
          )}
        </p>
      )}
    </div>
  )
}
