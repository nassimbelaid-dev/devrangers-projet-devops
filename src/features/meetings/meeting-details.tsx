"use client"

import { useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import {
  Bell,
  CalendarDays,
  Check,
  Circle,
  Clock3,
  MapPin,
  Pencil,
  Play,
  Square,
  Users,
} from "lucide-react"

import type {
  MeetingDetailDto,
  UpdateAttendanceInput,
} from "@/lib/api/meetings"

import { runMeetingCommand, updateMeetingAttendance } from "@/lib/api/meetings"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { agendaStatusLabels, civilDate, statusLabels } from "./meeting-display"

const stages = ["PLANNED", "IN_PROGRESS", "CLOSED", "MINUTES_SIGNED"] as const
const attendanceOptions = [
  { value: true, label: "Présent" },
  { value: false, label: "Absent" },
  { value: null, label: "Non renseigné" },
] as const
const actions = {
  start: {
    confirm: "Confirmer le démarrage de cette réunion ?",
    success: "La réunion a démarré.",
  },
  close: {
    confirm: "Confirmer la clôture de cette réunion ?",
    success: "La réunion est clôturée.",
  },
  cancel: {
    confirm: "Confirmer l’annulation de cette réunion ?",
    success: "La réunion est annulée.",
  },
  invitations: {
    confirm: "Confirmer l'envoi des convocations à tous les participants ?",
    success:
      "Les convocations ont été envoyées aux participants disposant d'un compte.",
  },
  reminders: {
    confirm: "Envoyer un rappel aux participants disposant d’un compte actif ?",
    success:
      "Le rappel a été envoyé aux participants disposant d’un compte actif.",
  },
} as const

export function MeetingDetails({
  meeting,
  initialTab = "infos",
  onClose,
  onEdit,
  onChanged,
}: {
  meeting: MeetingDetailDto
  initialTab?: "infos" | "participants"
  onClose: () => void
  onEdit: (current: MeetingDetailDto) => void
  onChanged: () => void
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const [updated, setUpdated] = useState<MeetingDetailDto>()
  const [notice, setNotice] = useState("")
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const current = updated ?? meeting
  const { participants, status } = current
  const isPlanned = status === "PLANNED"
  const inProgress = status === "IN_PROGRESS"
  const canCreateDecision =
    inProgress && hasCapability(user, "decisions.manage")
  const manage = hasCapability(user, "meetings.manage")
  const run = hasCapability(user, "meetings.run")
  const canTakeAttendance =
    inProgress && hasCapability(user, "attendance.manage")
  const stage = status === "CANCELLED" ? -1 : stages.indexOf(status)
  const stamps = [null, current.startedAt, current.closedAt, null]
  const formatInstant = (value: string) =>
    new Date(value).toLocaleString(lang, { timeZone: "Africa/Algiers" })

  async function mutate(
    operation: () => Promise<MeetingDetailDto>,
    success: string
  ) {
    if (busy) return
    setBusy(true)
    setError(undefined)
    setNotice("")
    try {
      setUpdated(await operation())
      setNotice(success)
      onChanged()
    } catch (error) {
      setError(error)
    } finally {
      setBusy(false)
    }
  }

  function command(action: keyof typeof actions) {
    if (!busy && window.confirm(t(actions[action].confirm))) {
      void mutate(
        () => runMeetingCommand(current.id, action),
        actions[action].success
      )
    }
  }

  function attendance(entries: UpdateAttendanceInput["entries"]) {
    if (entries.length)
      void mutate(
        () => updateMeetingAttendance(current.id, { entries }),
        "Présences enregistrées."
      )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="break-words">{current.title}</DialogTitle>
          <DialogDescription>
            {t("Informations et participants de la réunion.")}
          </DialogDescription>
        </DialogHeader>
        {stage >= 0 && (
          <section
            aria-label={t("Progression du workflow")}
            className="rounded-xl border p-4"
          >
            <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stages.map((step, index) => {
                const active = stage === index
                const complete = stage > index
                const Icon = complete ? Check : active ? Play : Circle
                const stamp = stamps[index]
                return (
                  <li
                    key={step}
                    aria-current={active ? "step" : undefined}
                    className={`min-w-0 rounded-lg p-2 text-center text-xs ${active ? "bg-primary text-primary-foreground" : complete ? "bg-muted" : "text-muted-foreground"}`}
                  >
                    <span className="flex items-center justify-center gap-1">
                      <Icon className="size-3.5" />
                      {t(statusLabels[step])}
                    </span>
                    {stamp && (
                      <time
                        dateTime={stamp}
                        className="mt-1 block text-[10px] opacity-80"
                      >
                        {formatInstant(stamp)}
                      </time>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )}
        {error !== undefined && <ApiFeedback error={error} />}
        {notice && (
          <p role="status" className="rounded-lg border px-3 py-2 text-sm">
            {t(notice)}
          </p>
        )}
        {isPlanned && manage && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div className="text-sm">
              <p className="font-medium">{t("Convocations")}</p>
              <p className="text-muted-foreground">
                {current.invitationsSentAt
                  ? t("Envoyées le {date}", {
                      date: formatInstant(current.invitationsSentAt),
                    })
                  : t("Non envoyées")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => command("cancel")}
              >
                {t("Annuler la réunion")}
              </Button>
              <Button disabled={busy} onClick={() => command("invitations")}>
                {t(
                  current.invitationsSentAt
                    ? "Renvoyer les convocations"
                    : "Envoyer les convocations"
                )}
              </Button>
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => command("reminders")}
              >
                <Bell className="size-4" />
                {t("Envoyer un rappel")}
              </Button>
            </div>
          </section>
        )}
        {run && isPlanned && (
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={busy} onClick={() => command("start")}>
              <Play className="size-4" />
              {t("Démarrer la réunion")}
            </Button>
            {(!participants.length ||
              !current.agenda.some(({ status }) => status === "APPROVED")) && (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Le démarrage exige au moins un participant et un point validé."
                )}
              </p>
            )}
          </div>
        )}
        {run && inProgress && (
          <div className="space-y-2">
            <Button
              disabled={busy || current.openBallotsCount > 0}
              variant="destructive"
              onClick={() => command("close")}
            >
              <Square className="size-4" />
              {t("Clôturer la réunion")}
            </Button>
            {current.openBallotsCount > 0 && (
              <p className="text-sm text-destructive">
                {t(
                  "La clôture est bloquée : {count} scrutin(s) sont encore ouverts.",
                  { count: current.openBallotsCount }
                )}
              </p>
            )}
          </div>
        )}
        {stage >= 2 && (
          <p className="text-xs text-muted-foreground">
            {t(
              "La rédaction et la signature du PV de cette réunion nécessitent le module PV connecté."
            )}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/${lang}/actions?meeting=${current.id}`}>
              {t("Décisions")}
            </Link>
          </Button>
          {canCreateDecision && (
            <Button asChild size="sm">
              <Link
                href={`/${lang}/actions?meeting=${current.id}&newDecision=1`}
              >
                {t("Nouvelle décision")}
              </Link>
            </Button>
          )}
        </div>
        <Tabs defaultValue={initialTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="infos">{t("Informations")}</TabsTrigger>
            <TabsTrigger value="participants">
              {t("Participants")} ({participants.length})
            </TabsTrigger>
            <TabsTrigger value="agenda">
              {t("Ordre du jour")} ({current.agenda.length})
            </TabsTrigger>
          </TabsList>
          <TabsContent value="infos" className="space-y-3 pt-3 text-sm">
            <Badge
              variant={status === "CANCELLED" ? "destructive" : "secondary"}
            >
              {t(statusLabels[status])}
            </Badge>
            <p className="flex items-center gap-2">
              <CalendarDays className="size-4 text-muted-foreground" />
              {civilDate(current.meetingDate, lang)}
            </p>
            <p className="flex items-center gap-2">
              <Clock3 className="size-4 text-muted-foreground" />
              {current.startTime} – {current.endTime}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="size-4 text-muted-foreground" />
              {current.location}
            </p>
            <p className="flex items-center gap-2">
              <Users className="size-4 text-muted-foreground" />
              {t("{count} membre(s) invité(s)", { count: participants.length })}
            </p>
            <div className="whitespace-pre-wrap break-words rounded-lg bg-muted/40 p-3">
              {current.description || t("Aucune description renseignée.")}
            </div>
          </TabsContent>
          <TabsContent value="participants" className="space-y-3 pt-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              {(["Présents", "Absents", "Non renseignés"] as const).map(
                (label, index) => (
                  <div key={label} className="rounded-lg border p-2">
                    <strong className="block text-lg">
                      {
                        participants.filter(
                          ({ attendance }) =>
                            attendance === attendanceOptions[index].value
                        ).length
                      }
                    </strong>
                    <span className="text-xs">{t(label)}</span>
                  </div>
                )
              )}
            </div>
            {canTakeAttendance && participants.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  attendance(
                    participants.map(({ id }) => ({
                      participantId: id,
                      attendance: true,
                    }))
                  )
                }
              >
                {t("Marquer tous présents")}
              </Button>
            )}
            {!participants.length && (
              <p className="text-sm text-muted-foreground">
                {t("Aucun participant sélectionné.")}
              </p>
            )}
            {participants.map((participant) => (
              <div
                key={participant.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div>
                  <span className="text-sm font-medium">
                    {participant.fullName}
                  </span>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      participant.mandate.kind === "TITULAR"
                        ? "Titulaire"
                        : "Suppléant"
                    )}{" "}
                    · {participant.mandate.seatLabel}
                  </p>
                  {participant.representsSeat && (
                    <Badge className="mt-1" variant="secondary">
                      {t("Représente le siège")}
                    </Badge>
                  )}
                </div>
                {canTakeAttendance ? (
                  <div className="flex flex-wrap gap-1">
                    {attendanceOptions.map(({ value, label }) => (
                      <Button
                        key={label}
                        size="sm"
                        disabled={busy}
                        aria-pressed={participant.attendance === value}
                        variant={
                          participant.attendance === value
                            ? "default"
                            : "outline"
                        }
                        onClick={() =>
                          attendance([
                            {
                              participantId: participant.id,
                              attendance: value,
                            },
                          ])
                        }
                      >
                        {t(label)}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <Badge variant="outline">
                    {t(
                      attendanceOptions.find(
                        ({ value }) => value === participant.attendance
                      )!.label
                    )}
                  </Badge>
                )}
              </div>
            ))}
          </TabsContent>
          <TabsContent value="agenda" className="space-y-2 pt-3">
            <Button asChild size="sm" variant="outline">
              <Link href={`/${lang}/agenda?meeting=${current.id}`}>
                {t("Ouvrir l’ordre du jour")}
              </Link>
            </Button>
            {!current.agenda.length && (
              <p className="text-sm text-muted-foreground">
                {t("Aucun point à l'ordre du jour.")}
              </p>
            )}
            {current.agenda.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    {item.sortOrder === null ? "" : `${item.sortOrder}. `}
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("Proposé par {name}", { name: item.authorName })}
                  </p>
                </div>
                <Badge variant="outline">
                  {t(agendaStatusLabels[item.status])}
                </Badge>
              </div>
            ))}
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t("Fermer")}
          </Button>
          {manage && isPlanned && (
            <Button disabled={busy} onClick={() => onEdit(current)}>
              <Pencil className="size-4" />
              {t("Modifier")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
