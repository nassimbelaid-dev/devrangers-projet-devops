"use client"

import { useCallback, useDeferredValue, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"
import { toast } from "sonner"
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Search,
  Users,
} from "lucide-react"

import type { MeetingDetailDto, MeetingSummaryDto } from "@/lib/api/meetings"
import type { LucideIcon } from "lucide-react"

import { getMeeting, listMeetings } from "@/lib/api/meetings"
import { hasCapability } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { MeetingCalendar } from "./meeting-calendar"
import { MeetingDetails } from "./meeting-details"
import { civilDate, statusLabels } from "./meeting-display"
import { MeetingForm } from "./meeting-form"

type Status = MeetingSummaryDto["status"]
type Editor = { id?: string; meeting?: MeetingDetailDto }
const statuses = Object.keys(statusLabels) as Status[]

async function countMeetings(signal: AbortSignal) {
  const [all, planned, closed, signed] = await Promise.all(
    ([undefined, "PLANNED", "CLOSED", "MINUTES_SIGNED"] as const).map(
      (status) => listMeetings({ status, pageSize: 1 }, signal)
    )
  )
  return {
    total: all.page.total,
    planned: planned.page.total,
    finished: closed.page.total + signed.page.total,
  }
}

export function MeetingsClient({
  seedIds,
}: {
  seedIds: Record<string, string>
}) {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const { user } = useAuth()
  const isAdmin = user?.role === "admin"
  const queryParams = useSearchParams()
  const requested = queryParams.get("meeting")
  const participantsTab = queryParams.get("tab") === "participants"
  const selectedId =
    requested &&
    (Object.hasOwn(seedIds, requested) ? seedIds[requested] : requested)
  const legacyLink = Boolean(
    selectedId &&
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(selectedId)
  )
  const [editor, setEditor] = useState<Editor | null>(null)
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<Status | "all">("all")
  const [page, setPage] = useState(1)
  const [view, setView] = useState<"list" | "calendar">("list")
  const q = useDeferredValue(search.trim())
  const filter = status === "all" ? undefined : status
  const canManage = hasCapability(user, "meetings.manage")
  const load = useCallback(
    (signal: AbortSignal) => listMeetings({ page, status: filter, q }, signal),
    [page, filter, q]
  )
  const query = useApiQuery(load, revision)
  const counts = useApiQuery(countMeetings, revision)
  const results = query.status === "ready" ? query.data : null
  const totalPages = results
    ? Math.max(1, Math.ceil(results.page.total / results.page.size))
    : 1

  function select(id?: string) {
    const url = new URL(window.location.href)
    if (id) url.searchParams.set("meeting", id)
    else url.searchParams.delete("meeting")
    url.searchParams.delete("tab")
    window.history.replaceState(null, "", url)
  }

  function refresh() {
    setRevision((current) => current + 1)
  }

  function save(meeting: MeetingDetailDto) {
    toast.success(
      t(
        editor?.id || editor?.meeting
          ? "Réunion modifiée."
          : "Réunion planifiée."
      )
    )
    setEditor(null)
    select(meeting.id)
    refresh()
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t(isAdmin ? "Réunions" : "Gestion des réunions")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              isAdmin
                ? "Consultez les réunions, leurs participants et leurs ordres du jour."
                : "Planifiez les réunions du comité, sélectionnez les participants et préparez les ordres du jour."
            )}
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => {
              select()
              setEditor({})
            }}
          >
            <Plus className="size-4" />
            {t("Nouvelle réunion")}
          </Button>
        )}
      </div>
      {legacyLink && (
        <p role="status" className="rounded-lg border p-3 text-sm">
          {t(
            "Le lien concerne une réunion de démonstration sans équivalent dans la base."
          )}
        </p>
      )}
      {counts.status === "error" && (
        <ApiFeedback error={counts.error} retry={counts.retry} />
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <MeetingCount
          label={t("Total réunions")}
          value={counts.status === "ready" ? counts.data.total : undefined}
          icon={CalendarDays}
        />
        <MeetingCount
          label={t("Planifiées")}
          value={counts.status === "ready" ? counts.data.planned : undefined}
          icon={Users}
        />
        <MeetingCount
          label={t("Clôturées / PV signés")}
          value={counts.status === "ready" ? counts.data.finished : undefined}
          icon={CheckCircle2}
        />
      </div>
      <Card className="min-w-0">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2">
            <Button
              variant={view === "list" ? "default" : "outline"}
              size="sm"
              onClick={() => setView("list")}
            >
              {t("Liste")}
            </Button>
            <Button
              variant={view === "calendar" ? "default" : "outline"}
              size="sm"
              onClick={() => setView("calendar")}
            >
              {t("Calendrier")}
            </Button>
          </div>
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="ps-9"
                maxLength={120}
                aria-label={t("Rechercher une réunion")}
                placeholder={t("Rechercher une réunion...")}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
            </div>
            <Select
              value={status}
              onValueChange={(value: Status | "all") => {
                setStatus(value)
                setPage(1)
              }}
            >
              <SelectTrigger aria-label={t("Filtrer par statut")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("Toutes")}</SelectItem>
                {statuses.map((state) => (
                  <SelectItem key={state} value={state}>
                    {t(statusLabels[state])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {view === "calendar" ? (
          <MeetingCalendar
            filter={filter}
            q={q}
            revision={revision}
            onSelectMeeting={select}
          />
        ) : (
          <>
            {query.status === "loading" && (
              <p role="status" className="p-4 text-sm">
                {t("Chargement…")}
              </p>
            )}
            {query.status === "error" && (
              <div className="p-4">
                <ApiFeedback error={query.error} retry={query.retry} />
              </div>
            )}
            {results && (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      {[
                        "Réunion",
                        "Date et heure",
                        "Salle",
                        "Participants",
                        "Statut",
                        "Actions",
                      ].map((label) => (
                        <TableHead key={label}>{t(label)}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!results.data.length && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-12 text-center text-muted-foreground"
                        >
                          {t("Aucune réunion ne correspond aux filtres.")}
                        </TableCell>
                      </TableRow>
                    )}
                    {results.data.map((meeting) => (
                      <TableRow key={meeting.id}>
                        <TableCell className="min-w-48 font-medium">
                          {meeting.title}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {civilDate(meeting.meetingDate, lang)}
                          <br />
                          <span className="text-xs text-muted-foreground">
                            {meeting.startTime} – {meeting.endTime}
                          </span>
                        </TableCell>
                        <TableCell className="min-w-36">
                          {meeting.location}
                        </TableCell>
                        <TableCell>{meeting.participantsCount}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              meeting.status === "CANCELLED"
                                ? "destructive"
                                : "outline"
                            }
                          >
                            {t(statusLabels[meeting.status])}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={t("Voir {name}", {
                                name: meeting.title,
                              })}
                              onClick={() => select(meeting.id)}
                            >
                              <Eye className="size-4" />
                              {t("Détails")}
                            </Button>
                            {canManage && meeting.status === "PLANNED" && (
                              <Button
                                variant="outline"
                                size="sm"
                                aria-label={t("Modifier {name}", {
                                  name: meeting.title,
                                })}
                                onClick={() => setEditor({ id: meeting.id })}
                              >
                                <Pencil className="size-4" />
                                {t("Modifier")}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-muted-foreground">
                  <p>
                    {t("{count} réunion(s) affichée(s) sur {total}.", {
                      count: results.data.length,
                      total: results.page.total,
                    })}
                  </p>
                  {(page > 1 || totalPages > 1) && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                      >
                        {t("Précédent")}
                      </Button>
                      <span>
                        {t("Page {page} sur {total}", {
                          page,
                          total: totalPages,
                        })}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page >= totalPages}
                        onClick={() => setPage(page + 1)}
                      >
                        {t("Suivant")}
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </Card>
      {editor && canManage ? (
        editor.id ? (
          <MeetingLoader
            key={editor.id}
            id={editor.id}
            close={() => setEditor(null)}
          >
            {(meeting) => (
              <MeetingForm
                initialMeeting={meeting}
                close={() => setEditor(null)}
                onSaved={save}
              />
            )}
          </MeetingLoader>
        ) : (
          <MeetingForm
            initialMeeting={editor.meeting}
            close={() => setEditor(null)}
            onSaved={save}
          />
        )
      ) : selectedId && !legacyLink ? (
        <MeetingLoader key={selectedId} id={selectedId} close={() => select()}>
          {(meeting) => (
            <MeetingDetails
              meeting={meeting}
              initialTab={participantsTab ? "participants" : "infos"}
              onClose={() => select()}
              onEdit={(current) => setEditor({ meeting: current })}
              onChanged={refresh}
            />
          )}
        </MeetingLoader>
      ) : null}
    </div>
  )
}

function MeetingLoader({
  id,
  close,
  children,
}: {
  id: string
  close: () => void
  children: (meeting: MeetingDetailDto) => React.ReactNode
}) {
  const t = useUiText()
  const load = useCallback(
    (signal: AbortSignal) => getMeeting(id, signal),
    [id]
  )
  const result = useApiQuery(load)
  if (result.status === "ready") return children(result.data)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Détails")}</DialogTitle>
          <DialogDescription>
            {t("Informations et participants de la réunion.")}
          </DialogDescription>
        </DialogHeader>
        {result.status === "error" ? (
          <ApiFeedback error={result.error} retry={result.retry} />
        ) : (
          <p role="status">{t("Chargement…")}</p>
        )}
        <Button variant="outline" onClick={close}>
          {t("Fermer")}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function MeetingCount({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value?: number
  icon: LucideIcon
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <Icon className="size-8 text-muted-foreground" />
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold">{value ?? "—"}</p>
        </div>
      </CardContent>
    </Card>
  )
}
