"use client"

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { decisionLabels } from "@/features/decisions/decision-badge"
import { useUiText } from "@/features/ui-text"
import {
  Archive,
  FileText,
  FolderOpen,
  Plus,
  ScrollText,
  Search,
} from "lucide-react"

import type { ApiPage } from "@/lib/api/client"
import type { CreateDocumentInput, DocumentDto } from "@/lib/api/documents"
import type { AuthUser } from "@/lib/auth/permissions"
import type { MeetingMinutes } from "./types"

import { listDecisions } from "@/lib/api/decisions"
import {
  createDocument,
  listDocuments,
  updateDocument,
} from "@/lib/api/documents"
import { listCalendarMeetings } from "@/lib/api/meetings"
import { hasPermission } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"
import {
  archiveDemoRecord,
  createMeetingMinutes,
  runMeetingWorkflow,
  useDemoCollection,
  useDemoData,
} from "@/lib/demo-store"

import { useApiQuery } from "@/hooks/use-api-query"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { DocumentDetails } from "./document-details"
import { DocumentForm } from "./document-form"
import {
  documentStatuses,
  documentTypeOptions,
  documentTypes,
} from "./document-labels"
import { MinutesEditor } from "./minutes-editor"
import { formatDate, meetingLabel } from "./utils"

type View = "library" | "minutes" | "archives"

function normalizeArchiveSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

async function loadPages<T>(load: (page: number) => Promise<ApiPage<T>>) {
  const first = await load(1)
  const rows = [...first.data]
  for (
    let page = 2;
    page <= Math.ceil(first.page.total / first.page.size);
    page++
  ) {
    rows.push(...(await load(page)).data)
  }
  return rows
}

const loadMeetings = (signal: AbortSignal) => listCalendarMeetings({}, signal)

async function loadMetrics(signal: AbortSignal) {
  const [total, approved, archived] = await Promise.all([
    listDocuments({ pageSize: 1 }, signal),
    listDocuments({ pageSize: 1, status: "APPROVED" }, signal),
    listDocuments({ pageSize: 1, status: "ARCHIVED" }, signal),
  ])
  return {
    total: total.page.total,
    approved: approved.page.total,
    archived: archived.page.total,
  }
}

export function DocumentsClient() {
  const { user } = useAuth()
  return (
    user && (
      <DocumentsWorkspace
        key={`${user.id}:${user.role}:${user.member?.id ?? ""}`}
        user={user}
      />
    )
  )
}

function DocumentsWorkspace({ user }: { user: AuthUser }) {
  const t = useUiText()
  const router = useRouter()
  const pathname = usePathname()
  const locale = pathname.split("/")[1] || "fr"
  const { decisions: simulatedDecisions } = useDemoData()
  const requestedDocument = useSearchParams().get("document")
  const canEditDocuments =
    hasPermission(user, "documents", "create") ||
    hasPermission(user, "documents", "edit")
  const canArchiveDocuments = hasPermission(user, "documents", "archive")
  const canApproveDocuments = hasPermission(user, "documents", "approve")
  const [operationNotice, setOperationNotice] = useState("")
  const [simulatedMeetings] = useDemoCollection("meetings")
  const [view, setView] = useState<View>("library")
  const [minutes, setMinutes] = useDemoCollection("minutes")
  const [selectedMinutesId, setSelectedMinutesId] = useState<string>("")
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DocumentDto | null>(null)
  const [newMinutesOpen, setNewMinutesOpen] = useState(false)
  const [newMeetingId, setNewMeetingId] = useState("")
  const [search, setSearch] = useState("")
  const [filterType, setFilterType] = useState<DocumentDto["type"] | "all">(
    "all"
  )
  const [filterStatus, setFilterStatus] = useState<
    "all" | "DRAFT" | "APPROVED"
  >("all")
  const [archiveMeeting, setArchiveMeeting] = useState("all")
  const [archiveDate, setArchiveDate] = useState("")
  const [archiveType, setArchiveType] = useState("all")
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const q = useDeferredValue(search.trim()).slice(0, 200)
  const loadLibrary = useCallback(
    (signal: AbortSignal) =>
      listDocuments(
        {
          excludeArchived: true,
          page,
          q,
          type: filterType === "all" ? undefined : filterType,
          status: filterStatus === "all" ? undefined : filterStatus,
        },
        signal
      ),
    [page, q, filterType, filterStatus]
  )
  const loadArchives = useCallback(
    (signal: AbortSignal) =>
      view === "archives" && archiveType !== "PV" && archiveType !== "decision"
        ? loadPages((page) =>
            listDocuments({ status: "ARCHIVED", page, pageSize: 100 }, signal)
          )
        : Promise.resolve([]),
    [view, archiveType]
  )
  const loadDecisions = useCallback(
    (signal: AbortSignal) =>
      (view === "archives" &&
        (archiveType === "all" || archiveType === "decision")) ||
      (view === "minutes" && q)
        ? loadPages((page) =>
            listDecisions(
              { page, pageSize: 100, q: view === "minutes" ? q : undefined },
              signal
            )
          )
        : Promise.resolve([]),
    [view, archiveType, q]
  )
  const library = useApiQuery(loadLibrary, revision)
  const metrics = useApiQuery(loadMetrics, revision)
  const archives = useApiQuery(loadArchives, revision)
  const meetingsQuery = useApiQuery(loadMeetings)
  const decisionSearch = useApiQuery(loadDecisions)
  const meetings = meetingsQuery.status === "ready" ? meetingsQuery.data : []
  const visibleDocuments = library.status === "ready" ? library.data.data : []
  const visibleDecisions =
    decisionSearch.status === "ready" ? decisionSearch.data : []

  function realMeetingTitle(id: string | null) {
    return id
      ? (meetings.find((item) => item.id === id)?.title ?? "—")
      : t("Non rattaché")
  }

  useEffect(() => {
    function updateViewFromHash() {
      setView(
        window.location.hash === "#pv"
          ? "minutes"
          : window.location.hash === "#archives"
            ? "archives"
            : "library"
      )
    }
    updateViewFromHash()
    window.addEventListener("hashchange", updateViewFromHash)
    return () => window.removeEventListener("hashchange", updateViewFromHash)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requested = params.get("minutes")
    if (requested && minutes.some((item) => item.id === requested)) {
      setSelectedMinutesId(requested)
      setView("minutes")
    }
  }, [minutes])

  function selectDocument(id?: string) {
    const url = new URL(window.location.href)
    if (id) url.searchParams.set("document", id)
    else url.searchParams.delete("document")
    window.history.replaceState(null, "", url)
  }
  const canSeeMinutes = useCallback(
    (pv: MeetingMinutes) =>
      user?.role === "secretary" ||
      user?.role === "president" ||
      pv.status === "Signé" ||
      pv.status === "Archivé",
    [user?.role]
  )
  const selectedMinutes =
    minutes.find((pv) => pv.id === selectedMinutesId && canSeeMinutes(pv)) ??
    minutes.find(canSeeMinutes)
  const canDraftMinutes = hasPermission(user, "minutes", "create")
  const eligibleMeetings = simulatedMeetings.filter(
    (meeting) =>
      (meeting.status === "En cours" || meeting.status === "Clôturée") &&
      !minutes.some((pv) => pv.meetingId === meeting.id)
  )
  const minutesSearch = useCallback(
    (pv: MeetingMinutes) => {
      const historical = pv.status !== "Brouillon"
      const meeting = historical
        ? pv.officialSnapshot?.meeting
        : simulatedMeetings.find((item) => item.id === pv.meetingId)
      const related = historical
        ? (pv.officialSnapshot?.decisions ?? [])
        : simulatedDecisions.filter((item) => item.meetingId === pv.meetingId)
      return [
        pv.reference,
        pv.summary,
        pv.nextSteps,
        pv.secretary,
        pv.president,
        pv.signedBy,
        meeting?.title,
        ...(meeting?.agenda ?? []).map((item) => item.title),
        ...related.flatMap((item) => [
          item.reference,
          item.title,
          item.description,
          item.status,
        ]),
        ...(pv.officialSnapshot?.actions ?? []).map((item) => item.title),
        ...(pv.officialSnapshot?.members ?? []).map((item) => item.name),
      ].join(" ")
    },
    [simulatedMeetings, simulatedDecisions]
  )
  const visibleMinutes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr")
    return minutes.filter((pv) => {
      const haystack = minutesSearch(pv).toLocaleLowerCase("fr")
      return (
        pv.status !== "Archivé" &&
        canSeeMinutes(pv) &&
        (!query || haystack.includes(query))
      )
    })
  }, [minutes, minutesSearch, search, canSeeMinutes])
  const minuteArchiveMeetings = simulatedMeetings.filter((meeting) =>
    minutes.some(
      (item) => item.status === "Archivé" && item.meetingId === meeting.id
    )
  )
  const archiveItems = [
    ...(archives.status === "ready" ? archives.data : []).map((item) => ({
      id: item.id,
      kind: t("Document de séance"),
      title: item.title,
      meetingId: item.meetingId,
      meetingTitle: realMeetingTitle(item.meetingId),
      date: item.archivedAt,
      by: null,
      filterType: item.type,
      type: t(documentTypes[item.type]),
      searchText: [
        item.title,
        item.reference,
        item.description,
        realMeetingTitle(item.meetingId),
      ].join(" "),
      action: () => selectDocument(item.id),
    })),
    ...minutes
      .filter((item) => item.status === "Archivé")
      .map((item) => ({
        id: item.id,
        kind: t("Procès-verbal signé (simulation)"),
        title: item.reference,
        meetingId: item.meetingId,
        meetingTitle: meetingLabel(item.meetingId, simulatedMeetings),
        date: item.archivedAt,
        by: item.archivedBy,
        filterType: "PV",
        type: "PV",
        searchText: minutesSearch(item),
        action: () => {
          setSelectedMinutesId(item.id)
          selectView("minutes")
        },
      })),
    ...visibleDecisions
      .filter((item) => item.archivedAt)
      .map((item) => ({
        id: item.id,
        kind: t("Décision"),
        title: item.reference + " · " + item.title,
        meetingId: item.meetingId,
        meetingTitle: item.meetingTitle,
        date: item.archivedAt,
        by: null,
        filterType: "decision",
        type: t("Décision"),
        searchText: [
          item.reference,
          item.title,
          item.description,
          item.meetingTitle,
        ].join(" "),
        action: () => {
          router.push(
            "/" + locale + "/actions?decision=" + encodeURIComponent(item.id)
          )
        },
      })),
  ]
    .filter(
      (item) =>
        (!archiveMeeting ||
          archiveMeeting === "all" ||
          item.meetingId === archiveMeeting) &&
        (!archiveDate || item.date?.slice(0, 10) === archiveDate) &&
        (archiveType === "all" ||
          item.filterType === archiveType ||
          (normalizeArchiveSearch(archiveType) === "proces verbal" &&
            item.type === "PV")) &&
        (!normalizeArchiveSearch(search) ||
          normalizeArchiveSearch(
            `${item.searchText} ${item.title} ${item.kind} ${item.type} ${item.by ?? ""} ${item.date ?? ""}`
          ).includes(normalizeArchiveSearch(search)))
    )
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))

  function documentChanged(notice: string) {
    setOperationNotice(t(notice))
    setRevision((value) => value + 1)
  }

  async function saveDocument(
    input: CreateDocumentInput,
    file?: File,
    note?: string
  ) {
    const saved = editing
      ? await updateDocument(editing.id, input)
      : await createDocument(input, file, note)
    if (input.visibility === "ARCHIVES" || !("title" in saved)) {
      selectDocument()
      documentChanged(
        "Document enregistré. Cette visibilité ne permet plus sa consultation dans votre bibliothèque."
      )
      return
    }
    documentChanged(
      editing ? "Le document a été modifié." : "Le document a été ajouté."
    )
    selectDocument(saved.id)
  }

  function createMinutes() {
    if (!canDraftMinutes) return
    if (
      !newMeetingId ||
      !eligibleMeetings.some((meeting) => meeting.id === newMeetingId)
    )
      return
    if (!user) return
    const result = createMeetingMinutes(newMeetingId, user)
    if (result.error || !result.id) {
      setOperationNotice(result.error ? t(result.error) : "")
      return
    }
    setSelectedMinutesId(result.id)
    setNewMeetingId("")
    setNewMinutesOpen(false)
    setView("minutes")
  }
  function saveMinutes(next: MeetingMinutes) {
    if (
      !canDraftMinutes ||
      next.status !== "Brouillon" ||
      !["En cours", "Clôturée"].includes(
        simulatedMeetings.find((meeting) => meeting.id === next.meetingId)
          ?.status ?? ""
      )
    )
      return "Votre rôle ne permet pas de modifier ce procès-verbal."
    const meeting = simulatedMeetings.find((item) => item.id === next.meetingId)
    const sharedAttendance = meeting?.attendance
      ? Object.entries(meeting.attendance)
          .filter(([, present]) => present)
          .map(([memberId]) => memberId)
      : next.presentMemberIds
    return setMinutes((current) =>
      current.map((item) =>
        item.id === next.id
          ? { ...next, presentMemberIds: sharedAttendance }
          : item
      )
    )
  }
  function runMinutesWorkflow(
    action: "submit-minutes" | "return-minutes" | "sign-minutes",
    pv: MeetingMinutes
  ) {
    if (!user) return t("Utilisateur non connecté.")
    if (action === "submit-minutes") {
      const issue = saveMinutes(pv)
      if (issue) return issue
    }
    const result = runMeetingWorkflow(action, pv.meetingId, user, pv.id)
    return result.error ?? null
  }
  function selectView(next: string) {
    const target = next === "minutes" || next === "archives" ? next : "library"
    setView(target)
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}${target === "minutes" ? "#pv" : target === "archives" ? "#archives" : "#bibliotheque"}`
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-10 pb-16 sm:space-y-12">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("Documents et procès-verbaux")}
        </h1>
        <p className="max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
          {t(
            "Retrouvez les documents du comité et préparez les comptes rendus des réunions dans un espace de travail clair."
          )}
        </p>
      </header>

      <Tabs value={view} onValueChange={selectView} className="space-y-9">
        <TabsList className="flex h-auto flex-wrap">
          <TabsTrigger value="library">
            <FolderOpen className="mr-2 size-4" />
            {t("Bibliothèque")}
          </TabsTrigger>
          <TabsTrigger value="minutes">
            <ScrollText className="mr-2 size-4" />
            {t("Procès-verbaux")}
          </TabsTrigger>
          <TabsTrigger value="archives">
            <Archive className="mr-2 size-4" />
            {t("Archives")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="library" className="space-y-10">
          <div className="grid grid-cols-3 divide-x rounded-xl border bg-card py-7">
            <Metric
              label={t("Documents")}
              value={
                metrics.status === "ready" ? metrics.data.total : undefined
              }
            />
            <Metric
              label={t("Validés")}
              value={
                metrics.status === "ready" ? metrics.data.approved : undefined
              }
            />
            <Metric
              label={t("Archivés")}
              value={
                metrics.status === "ready" ? metrics.data.archived : undefined
              }
            />
          </div>
          {metrics.status === "error" && (
            <ApiFeedback error={metrics.error} retry={metrics.retry} />
          )}
          <section className="space-y-6">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold tracking-tight">
                  {t("Bibliothèque documentaire")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("Classement, versions et rattachement aux réunions.")}
                </p>
              </div>
              {canEditDocuments && (
                <Button
                  disabled={meetingsQuery.status !== "ready"}
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  <Plus className="mr-2 size-4" />
                  {t("Ajouter un document")}
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative min-w-0 md:max-w-sm md:flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder={t("Rechercher un document…")}
                  aria-label={t("Rechercher un document")}
                  value={search}
                  maxLength={200}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                />
              </div>
              <Select
                value={filterType}
                onValueChange={(value: typeof filterType) => {
                  setFilterType(value)
                  setPage(1)
                }}
              >
                <SelectTrigger
                  aria-label={t("Filtrer par type")}
                  className="w-full md:w-48"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("Tous les types")}</SelectItem>
                  {documentTypeOptions.map((item) => (
                    <SelectItem value={item} key={item}>
                      {t(documentTypes[item])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={filterStatus}
                onValueChange={(value: typeof filterStatus) => {
                  setFilterStatus(value)
                  setPage(1)
                }}
              >
                <SelectTrigger
                  aria-label={t("Filtrer par statut")}
                  className="w-full md:w-40"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("Tous les statuts")}</SelectItem>
                  <SelectItem value="DRAFT">{t("Brouillon")}</SelectItem>
                  <SelectItem value="APPROVED">{t("Validé")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-muted/40 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-6 py-4 font-medium">{t("Document")}</th>
                      <th className="px-5 py-4 font-medium">{t("Type")}</th>
                      <th className="px-5 py-4 font-medium">{t("Statut")}</th>
                      <th className="px-5 py-4 font-medium">{t("Version")}</th>
                      <th className="px-5 py-4 font-medium">
                        {t("Mise à jour")}
                      </th>
                      <th className="px-6 py-4 text-right font-medium">
                        {t("Action")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {visibleDocuments.map((doc) => (
                      <tr
                        key={doc.id}
                        className="transition-colors hover:bg-muted/30"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-start gap-3">
                            <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="font-medium">{doc.title}</p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {doc.reference} ·{" "}
                                {realMeetingTitle(doc.meetingId)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-5 text-muted-foreground">
                          {t(documentTypes[doc.type])}
                        </td>
                        <td className="px-5 py-5">
                          <Badge
                            variant={
                              doc.status === "APPROVED"
                                ? "secondary"
                                : "outline"
                            }
                          >
                            {t(documentStatuses[doc.status])}
                          </Badge>
                        </td>
                        <td className="px-5 py-5 text-muted-foreground">
                          {doc.latestVersion !== null
                            ? "v" + doc.latestVersion
                            : "—"}
                        </td>
                        <td className="px-5 py-5 text-muted-foreground">
                          {formatDate(doc.updatedAt ?? "") || "—"}
                        </td>
                        <td className="px-6 py-5 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => selectDocument(doc.id)}
                          >
                            {t("Consulter")}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {library.status === "loading" && (
                <p role="status" className="p-5">
                  {t("Chargement…")}
                </p>
              )}
              {library.status === "error" && (
                <div className="p-5">
                  <ApiFeedback error={library.error} retry={library.retry} />
                </div>
              )}
              {library.status === "ready" && !visibleDocuments.length && (
                <div className="py-14 text-center text-sm text-muted-foreground">
                  {t("Aucun document ne correspond à ces critères.")}
                </div>
              )}
            </div>
            {library.status === "ready" &&
              (page > 1 ||
                library.data.page.total > library.data.page.size) && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    {t("Précédent")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      page * library.data.page.size >= library.data.page.total
                    }
                    onClick={() => setPage(page + 1)}
                  >
                    {t("Suivant")}
                  </Button>
                </div>
              )}
          </section>
        </TabsContent>

        <TabsContent value="minutes" className="space-y-9">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <h2 className="text-xl font-semibold tracking-tight">
                {t("Procès-verbaux")}
              </h2>
              <p className="max-w-xl text-sm leading-6 text-muted-foreground">
                {t(
                  "Préparation, relecture et simulation de validation des comptes rendus."
                )}
              </p>
            </div>
            {canDraftMinutes && (
              <Button
                onClick={() => setNewMinutesOpen(true)}
                disabled={!eligibleMeetings.length}
              >
                <Plus className="mr-2 size-4" />
                {t("Nouveau procès-verbal")}
              </Button>
            )}
          </div>
          <div className="relative max-w-lg">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={t("Rechercher dans les PV et décisions…")}
              aria-label={t("Rechercher dans les PV et décisions")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleMinutes.map((pv) => (
              <button
                type="button"
                key={pv.id}
                onClick={() => setSelectedMinutesId(pv.id)}
                aria-pressed={selectedMinutes?.id === pv.id}
                className={`min-w-0 space-y-4 rounded-xl border bg-card p-5 text-left transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedMinutes?.id === pv.id ? "border-primary/60 ring-1 ring-primary/20" : ""}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {pv.reference}
                  </span>
                  <Badge
                    variant={
                      pv.status === "Signé" || pv.status === "Archivé"
                        ? "secondary"
                        : "outline"
                    }
                  >
                    {t(pv.status)}
                  </Badge>
                </div>
                <p className="line-clamp-2 text-sm font-semibold leading-6">
                  {meetingLabel(pv.meetingId, simulatedMeetings)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("Mis à jour le {date} · v{version}", {
                    date: formatDate(pv.updatedAt),
                    version: pv.version,
                  })}
                </p>
              </button>
            ))}
          </div>
          {search.trim() && (
            <section className="space-y-3 border-t pt-6">
              <h3 className="font-semibold">
                {t("Décisions trouvées")} (
                {decisionSearch.status === "ready"
                  ? visibleDecisions.length
                  : "—"}
                )
              </h3>
              {decisionSearch.status === "loading" && (
                <p role="status">{t("Chargement…")}</p>
              )}
              {decisionSearch.status === "error" && (
                <ApiFeedback
                  error={decisionSearch.error}
                  retry={decisionSearch.retry}
                />
              )}
              {decisionSearch.status === "ready" &&
                (visibleDecisions.length ? (
                  visibleDecisions.map((decision) => (
                    <article
                      key={decision.id}
                      className="rounded-lg border p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">
                          {decision.reference} · {decision.title}
                        </p>
                        <Badge variant="outline">
                          {t(decisionLabels[decision.status])}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {decision.description}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {decision.meetingTitle}
                      </p>
                    </article>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("Aucune décision correspondante.")}
                  </p>
                ))}
            </section>
          )}
          {selectedMinutes ? (
            <section className="space-y-7 border-t pt-9">
              <MinutesEditor
                key={selectedMinutes.id}
                minutes={selectedMinutes}
                onSave={saveMinutes}
                onArchive={(id) => archiveDemoRecord("minutes", id)}
                onWorkflow={runMinutesWorkflow}
              />
            </section>
          ) : (
            <p className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
              {t("Créez ou recherchez un procès-verbal.")}
            </p>
          )}
        </TabsContent>

        <TabsContent value="archives" className="space-y-7">
          <div>
            <h2 className="text-xl font-semibold">{t("Archives")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t(
                "Consultation des documents, décisions et PV archivés. Les éléments archivés sont en lecture seule."
              )}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select value={archiveMeeting} onValueChange={setArchiveMeeting}>
              <SelectTrigger aria-label={t("Filtrer par réunion")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("Toutes les réunions")}</SelectItem>
                {[...meetings, ...minuteArchiveMeetings].map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="date"
              aria-label={t("Filtrer par date d’archivage")}
              value={archiveDate}
              onChange={(event) => setArchiveDate(event.target.value)}
            />
            <Select value={archiveType} onValueChange={setArchiveType}>
              <SelectTrigger aria-label={t("Filtrer par type de document")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("Tous les types")}</SelectItem>
                {documentTypeOptions.map((item) => (
                  <SelectItem key={item} value={item}>
                    {t(documentTypes[item])}
                  </SelectItem>
                ))}
                <SelectItem value="PV">{t("Procès-verbal")}</SelectItem>
                <SelectItem value="decision">{t("Décision")}</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder={t("Rechercher dans les archives")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-3">
            {archiveItems.map((item) => (
              <article
                key={`${item.kind}-${item.id}`}
                className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:px-5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{item.kind}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {item.type}
                    </span>
                  </div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.meetingTitle} ·{" "}
                    {item.date ? formatDate(item.date) : "—"} ·{" "}
                    {item.by || t("Responsable inconnu")}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={item.action}>
                  {t("Consulter")}
                </Button>
              </article>
            ))}
            {archives.status === "loading" ||
            decisionSearch.status === "loading" ? (
              <p role="status">{t("Chargement…")}</p>
            ) : null}
            {archives.status === "error" && (
              <ApiFeedback error={archives.error} retry={archives.retry} />
            )}
            {decisionSearch.status === "error" && (
              <ApiFeedback
                error={decisionSearch.error}
                retry={decisionSearch.retry}
              />
            )}
            {archives.status === "ready" &&
              decisionSearch.status === "ready" &&
              archiveItems.length === 0 && (
                <p className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
                  {t("Aucune archive pour le moment.")}
                </p>
              )}
          </div>
          {canArchiveDocuments && (
            <div className="flex flex-wrap items-center gap-3 border-t pt-6">
              <Button asChild size="sm" variant="outline">
                <Link href={`/${locale}/actions?view=decisions`}>
                  {t("Consulter les décisions")}
                </Link>
              </Button>
              <p className="text-sm text-muted-foreground">
                {t("L’archivage des décisions dépend du service Archives.")}
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {operationNotice && (
        <p role="status" className="rounded-lg border px-4 py-3 text-sm">
          {operationNotice}
        </p>
      )}
      {meetingsQuery.status === "error" && (
        <ApiFeedback error={meetingsQuery.error} retry={meetingsQuery.retry} />
      )}
      {formOpen && meetingsQuery.status === "ready" && (
        <DocumentForm
          key={editing?.id ?? "new"}
          initial={editing}
          meetings={meetings}
          onClose={() => setFormOpen(false)}
          onSave={saveDocument}
        />
      )}
      {requestedDocument && !formOpen && (
        <DocumentDetails
          key={requestedDocument}
          id={requestedDocument}
          meetings={meetings}
          close={() => selectDocument()}
          onChanged={documentChanged}
          onEdit={(document) => {
            setEditing(document)
            setFormOpen(true)
          }}
          canEdit={canEditDocuments}
          canApprove={canApproveDocuments}
        />
      )}

      <Dialog open={newMinutesOpen} onOpenChange={setNewMinutesOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Nouveau procès-verbal")}</DialogTitle>
            <DialogDescription>
              {t("Sélectionnez une réunion sans procès-verbal associé.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-5">
            <Label htmlFor="pv-meeting">{t("Réunion *")}</Label>
            <Select value={newMeetingId} onValueChange={setNewMeetingId}>
              <SelectTrigger id="pv-meeting">
                <SelectValue placeholder={t("Choisir une réunion")} />
              </SelectTrigger>
              <SelectContent>
                {eligibleMeetings.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewMinutesOpen(false)}>
              {t("Annuler")}
            </Button>
            <Button disabled={!newMeetingId} onClick={createMinutes}>
              {t("Créer le brouillon")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Metric({ label, value }: { label: string; value?: number }) {
  return (
    <div className="space-y-2 px-2 text-center">
      <p className="text-xs text-muted-foreground sm:text-sm">{label}</p>
      <p className="text-2xl font-semibold tabular-nums sm:text-3xl">
        {value ?? "—"}
      </p>
    </div>
  )
}
