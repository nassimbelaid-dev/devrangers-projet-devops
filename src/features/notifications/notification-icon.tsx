import {
  Archive,
  Bell,
  CalendarClock,
  CalendarDays,
  CircleX,
  Clock3,
  FileCheck2,
  ListTodo,
  UserRound,
} from "lucide-react"

import type { NotificationDto } from "@/lib/api/notifications"

export function NotificationIcon({ kind }: { kind: NotificationDto["kind"] }) {
  const Icon = {
    CONVOCATION: CalendarDays,
    REUNION_MODIFIEE: CalendarDays,
    REUNION_ANNULEE: CircleX,
    RAPPEL_REUNION: Clock3,
    PROPOSITION_AGENDA: Bell,
    REVUE_AGENDA: FileCheck2,
    ECHEANCE_ACTION: ListTodo,
    ACTION_ATTRIBUEE: UserRound,
    ACTION_REATTRIBUEE: UserRound,
    ACTION_ECHEANCE_MODIFIEE: CalendarClock,
    RAPPEL_ACTION: Clock3,
    ACTION_EN_RETARD: CircleX,
    AVIS_DECISION: FileCheck2,
    PV_SIGNATURE: FileCheck2,
    PV_CORRECTION: FileCheck2,
    PV_SIGNE: FileCheck2,
    PV_ARCHIVES: Archive,
  }[kind]

  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted/60 text-foreground/80">
      <Icon className="size-4" aria-hidden="true" />
    </span>
  )
}
