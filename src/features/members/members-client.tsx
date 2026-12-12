"use client"

import { useCallback, useDeferredValue, useEffect, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { toast } from "sonner"
import {
  CalendarClock,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserRoundPlus,
  Users,
} from "lucide-react"

import type {
  ListMembersQuery,
  MandateDto,
  MemberDto,
  SeatDto,
} from "@/lib/api/committee"
import type { LucideIcon } from "lucide-react"

import {
  createMandate,
  createMember,
  deleteMember,
  listMembers,
  listSeats,
  updateMandate,
  updateMember,
} from "@/lib/api/committee"
import { hasPermission } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import { CommitteeDialog } from "./committee-dialog"
import {
  CommitteeError,
  CommitteeLoading,
  StatusBadge,
  functionLabels,
  kindLabels,
  statusLabels,
} from "./committee-display"
import { MandateForm } from "./mandate-form"
import { MemberDetails } from "./member-details"
import { MemberForm } from "./member-form"
import { SeatsPanel } from "./seats-panel"
import { useCommitteeQuery } from "./use-committee-query"
import { formatDate, todayIso } from "./utils"

type MemberFilters = Pick<
  ListMembersQuery,
  "function" | "kind" | "seatId" | "status"
>
type Overlay =
  | { kind: "details"; id: string; tab: "identity" | "mandate" }
  | { kind: "create" }
  | { kind: "edit" | "delete"; member: MemberDto }
  | { kind: "mandate"; id: string; initial?: MandateDto }

const loadCurrentSeats = (signal: AbortSignal) => listSeats(undefined, signal)
const loadMemberCount = (signal: AbortSignal) =>
  listMembers({ pageSize: 1 }, signal)
const NO_SEATS: SeatDto[] = []

export function MembersClient() {
  const t = useUiText()
  const { user } = useAuth()
  const canManage = hasPermission(user, "members", "manageMembers")
  const [view, setView] = useState<"members" | "seats">("members")
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [revision, setRevision] = useState(0)
  const totals = useCommitteeQuery(loadMemberCount, revision)
  const occupancy = useCommitteeQuery(loadCurrentSeats, revision)
  const seats = occupancy.status === "ready" ? occupancy.data : NO_SEATS

  const today = todayIso()
  const expiryDay = new Date(Date.parse(today) + 90 * 86_400_000)
    .toISOString()
    .slice(0, 10)
  const occupants = seats
    .flatMap(({ titular, substitute }) => [titular, substitute])
    .filter((occupant) => occupant !== null)
  const active = occupancy.status === "ready" ? occupants.length : null
  const substitutes =
    occupancy.status === "ready"
      ? seats.filter((seat) => seat.substitute).length
      : null
  const expiring =
    occupancy.status === "ready"
      ? occupants.filter((mandate) => mandate.endDate <= expiryDay).length
      : null

  function saved(message: string) {
    setRevision((current) => current + 1)
    toast.success(message)
  }

  function showMember(id: string, tab: "identity" | "mandate" = "identity") {
    setOverlay({ kind: "details", id, tab })
  }

  function showEdit(member: MemberDto) {
    setOverlay({ kind: "edit", member })
  }

  const close = () => setOverlay(null)

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("Membres et mandats")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "Gérez l'annuaire, les fonctions, les périodes de mandat et les suppléants du comité scientifique."
            )}
          </p>
        </div>
        {canManage && (
          <Button
            disabled={seats.length === 0}
            onClick={() => setOverlay({ kind: "create" })}
          >
            <Plus className="me-2 size-4" />
            {t("Ajouter un membre")}
          </Button>
        )}
      </div>

      {canManage && occupancy.status === "ready" && seats.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("Créez un siège avant d’ajouter un membre.")}
        </p>
      )}
      {totals.status === "error" && (
        <CommitteeError error={totals.error} retry={totals.retry} />
      )}
      {occupancy.status === "error" && (
        <CommitteeError error={occupancy.error} retry={occupancy.retry} />
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={t("Total des membres")}
          value={totals.status === "ready" ? totals.data.page.total : null}
          icon={Users}
        />
        <StatCard
          title={t("Mandats en cours")}
          value={active}
          icon={UserCheck}
        />
        <StatCard
          title={t("Suppléants actifs")}
          value={substitutes}
          icon={UserRoundPlus}
        />
        <StatCard
          title={t("Mandats à échéance (90 j)")}
          value={expiring}
          icon={CalendarClock}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          aria-pressed={view === "members"}
          variant={view === "members" ? "default" : "outline"}
          onClick={() => setView("members")}
        >
          {t("Annuaire des membres")}
        </Button>
        <Button
          aria-pressed={view === "seats"}
          variant={view === "seats" ? "default" : "outline"}
          onClick={() => setView("seats")}
        >
          {t("Sièges et suppléances")}
        </Button>
      </div>

      <div hidden={view !== "members"}>
        <MemberDirectory
          seats={seats}
          revision={revision}
          onView={showMember}
          onEdit={canManage ? showEdit : undefined}
          onDelete={
            canManage
              ? (member) => setOverlay({ kind: "delete", member })
              : undefined
          }
        />
      </div>
      {view === "seats" && (
        <SeatsPanel
          canManage={canManage}
          revision={revision}
          onMember={showMember}
          onSaved={saved}
        />
      )}

      {overlay?.kind === "details" && (
        <MemberDetails
          id={overlay.id}
          revision={revision}
          tab={overlay.tab}
          onClose={close}
          onEdit={canManage ? showEdit : undefined}
          onMandate={
            canManage && seats.length > 0
              ? (initial) =>
                  setOverlay({ kind: "mandate", id: overlay.id, initial })
              : undefined
          }
        />
      )}
      {canManage && overlay?.kind === "create" && (
        <MemberForm
          seats={seats}
          onClose={close}
          onSave={async (input) => {
            await createMember(input)
            saved(t("Membre ajouté."))
          }}
        />
      )}
      {canManage && overlay?.kind === "edit" && (
        <MemberForm
          member={overlay.member}
          onClose={close}
          onSave={async (input) => {
            await updateMember(overlay.member.id, input)
            saved(t("Membre modifié."))
          }}
        />
      )}
      {canManage && overlay?.kind === "delete" && (
        <CommitteeDialog
          title={t("Supprimer ce membre ?")}
          description={t(
            "{name} et ses mandats seront supprimés si aucune donnée métier ni aucun compte ne les référence.",
            { name: overlay.member.fullName }
          )}
          submitLabel={t("Supprimer")}
          destructive
          onClose={close}
          onSubmit={async () => {
            await deleteMember(overlay.member.id)
            saved(t("Membre supprimé."))
          }}
        />
      )}
      {canManage && overlay?.kind === "mandate" && (
        <MandateForm
          seats={seats}
          initial={overlay.initial}
          onClose={() => showMember(overlay.id, "mandate")}
          onSave={async (input) => {
            if (overlay.initial) await updateMandate(overlay.initial.id, input)
            else await createMandate(overlay.id, input)
            saved(t(overlay.initial ? "Mandat modifié." : "Mandat ajouté."))
          }}
        />
      )}
    </div>
  )
}

function MemberDirectory({
  seats,
  revision,
  onView,
  onEdit,
  onDelete,
}: {
  seats: SeatDto[]
  revision: number
  onView: (id: string) => void
  onEdit?: (member: MemberDto) => void
  onDelete?: (member: MemberDto) => void
}) {
  const t = useUiText()
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<MemberFilters>({})
  const [page, setPage] = useState(1)
  const q = useDeferredValue(search.trim())
  const load = useCallback(
    (signal: AbortSignal) => listMembers({ ...filters, q, page }, signal),
    [filters, q, page]
  )
  const query = useCommitteeQuery(load, revision)
  const result = query.status === "ready" ? query.data : null
  const lastPage = result
    ? Math.max(1, Math.ceil(result.page.total / result.page.size))
    : null

  useEffect(() => {
    if (lastPage !== null && page > lastPage) setPage(lastPage)
  }, [lastPage, page])

  function filter(key: keyof MemberFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value || undefined }))
    setPage(1)
  }

  return (
    <Card>
      <div className="space-y-3 p-4">
        <div>
          <h2 className="font-semibold">{t("Annuaire du comité")}</h2>
          {result && (
            <p className="text-sm text-muted-foreground">
              {t("{count} membre(s) affiché(s) sur {total}.", {
                count: result.data.length,
                total: result.page.total,
              })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="ps-9"
              aria-label={t("Rechercher un membre")}
              placeholder={t("Nom ou adresse e-mail")}
              maxLength={100}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <FilterSelect
            label={t("Filtrer par fonction")}
            all={t("Toutes les fonctions")}
            options={Object.entries(functionLabels).map(([key, label]) => [
              key,
              t(label),
            ])}
            value={filters.function}
            onChange={(value) => filter("function", value)}
          />
          <FilterSelect
            label={t("Filtrer par mandat")}
            all={t("Tous les mandats")}
            options={Object.entries(statusLabels).map(([key, label]) => [
              key,
              t(label),
            ])}
            value={filters.status}
            onChange={(value) => filter("status", value)}
          />
          <FilterSelect
            label={t("Filtrer par qualité")}
            all={t("Toutes les qualités")}
            options={Object.entries(kindLabels).map(([key, label]) => [
              key,
              t(label),
            ])}
            value={filters.kind}
            onChange={(value) => filter("kind", value)}
          />
          <FilterSelect
            label={t("Filtrer par siège")}
            all={t("Tous les sièges")}
            options={seats.map((seat) => [seat.id, seat.label])}
            value={filters.seatId}
            onChange={(value) => filter("seatId", value)}
          />
        </div>
      </div>
      {query.status === "loading" && <CommitteeLoading />}
      {query.status === "error" && (
        <div className="px-4 pb-4">
          <CommitteeError error={query.error} retry={query.retry} />
        </div>
      )}
      {result && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Membre")}</TableHead>
                <TableHead>{t("Fonction")}</TableHead>
                <TableHead>{t("Siège / qualité")}</TableHead>
                <TableHead>{t("Mandat")}</TableHead>
                <TableHead>{t("Statut")}</TableHead>
                <TableHead className="text-end">{t("Actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-12 text-center text-muted-foreground"
                  >
                    {t("Aucun membre ne correspond à ces critères.")}
                  </TableCell>
                </TableRow>
              )}
              {result.data.map((member) => {
                const mandate = member.matchingMandate ?? member.currentMandate
                return (
                  <TableRow key={member.id}>
                    <TableCell>
                      <p className="font-medium">{member.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {member.email}
                      </p>
                    </TableCell>
                    <TableCell>
                      {mandate ? t(functionLabels[mandate.function]) : "—"}
                    </TableCell>
                    <TableCell>
                      {mandate ? (
                        <>
                          <p>{mandate.seatLabel}</p>
                          <p className="text-xs text-muted-foreground">
                            {t(kindLabels[mandate.kind])}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {mandate
                        ? [
                            formatDate(mandate.startDate),
                            formatDate(mandate.endDate),
                          ].join(" — ")
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {mandate ? (
                        <StatusBadge status={mandate.status} />
                      ) : (
                        <Badge variant="secondary">
                          {t("Sans mandat en cours")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("Voir {name}", {
                            name: member.fullName,
                          })}
                          onClick={() => onView(member.id)}
                        >
                          <Eye className="size-4" />
                        </Button>
                        {onEdit && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t("Modifier {name}", {
                              name: member.fullName,
                            })}
                            onClick={() => onEdit(member)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                        {onDelete && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t("Supprimer {name}", {
                              name: member.fullName,
                            })}
                            onClick={() => onDelete(member)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {lastPage !== null && lastPage > 1 && (
            <div className="flex flex-wrap items-center justify-end gap-3 p-4 text-sm">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t("Précédent")}
              </Button>
              <span>
                {t("Page {page} sur {total}", { page, total: lastPage })}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= lastPage}
                onClick={() => setPage(page + 1)}
              >
                {t("Suivant")}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function FilterSelect({
  label,
  all,
  options,
  value,
  onChange,
}: {
  label: string
  all: string
  options: [string, string][]
  value?: string
  onChange: (value: string) => void
}) {
  return (
    <Select
      value={value ?? "all"}
      onValueChange={(value) => onChange(value === "all" ? "" : value)}
    >
      <SelectTrigger aria-label={label} className="w-full sm:w-auto">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map(([key, label]) => (
          <SelectItem key={key} value={key}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function StatCard({
  title,
  value,
  icon: Icon,
}: {
  title: string
  value: number | null
  icon: LucideIcon
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-5">
        <Icon className="size-8 shrink-0 text-muted-foreground" />
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-2xl font-semibold">{value ?? "—"}</p>
        </div>
      </CardContent>
    </Card>
  )
}
