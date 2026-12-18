"use client"

import { useCallback, useState } from "react"
import { useParams } from "next/navigation"
import { useUiText } from "@/features/ui-text"

import {
  getAuditFilters,
  listAuditEvents,
  listAuditSearchCandidates,
} from "@/lib/api/audit"
import { hasPermission } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ApiFeedback } from "@/components/auth/api-feedback"
import {
  auditActorName,
  auditActorRole,
  auditDayBoundary,
  auditDetailLines,
  auditModuleLabel,
  auditOperationLabel,
  auditTimeZone,
  matchesAuditSearch,
  normalizeAuditSearch,
} from "./presentation"

const pageSize = 10
const noOptions = { actors: [], operations: [], entityTypes: [] }

export function AuditClient() {
  const { user } = useAuth()
  return user?.role === "admin" &&
    user.isActive !== false &&
    hasPermission(user, "audit") ? (
    <AuditJournal key={user.id} />
  ) : null
}

function withDistinctLabels(options: { value: string; label: string }[]) {
  const counts = new Map<string, number>()
  for (const { label } of options)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  return options.map(({ value, label }) => ({
    value,
    label: counts.get(label) === 1 ? label : `${label} · ${value}`,
  }))
}

function AuditJournal() {
  const t = useUiText()
  const { lang } = useParams<{ lang: string }>()
  const [query, setQuery] = useState("")
  const [actor, setActor] = useState("")
  const [operation, setOperation] = useState("")
  const [module, setModule] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [page, setPage] = useState(1)

  const search = normalizeAuditSearch(query)
  const searching = Boolean(search)
  const fromInstant = auditDayBoundary(from)
  const toInstant = auditDayBoundary(to, true)
  const invalidPeriod =
    fromInstant === null ||
    toInstant === null ||
    Boolean(from && to && from > to)
  const requestPage = searching ? 1 : page
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (invalidPeriod) return null
      const filters = {
        actorAccountId: actor || undefined,
        operation: operation || undefined,
        entityType: module || undefined,
        from: fromInstant ?? undefined,
        to: toInstant ?? undefined,
      }
      if (searching) {
        const data = await listAuditSearchCandidates(filters, signal)
        return { data, total: data.length }
      }
      const result = await listAuditEvents(
        { ...filters, page: requestPage, pageSize },
        signal
      )
      return { data: result.data, total: result.page.total }
    },
    [
      actor,
      operation,
      module,
      fromInstant,
      toInstant,
      invalidPeriod,
      searching,
      requestPage,
    ]
  )
  const filtersQuery = useApiQuery(getAuditFilters)
  const results = useApiQuery(load)
  const options =
    filtersQuery.status === "ready" ? filtersQuery.data : noOptions
  const data = results.status === "ready" ? results.data : null
  const matches = searching
    ? data?.data.filter((event) => matchesAuditSearch(event, search, t))
    : undefined
  const total = Math.max(
    1,
    Math.ceil((matches?.length ?? data?.total ?? 0) / pageSize)
  )
  const current = Math.min(page, total)
  const rows = matches
    ? matches.slice((current - 1) * pageSize, current * pageSize)
    : (data?.data ?? [])
  const selects = [
    {
      id: "audit-actor",
      label: "Utilisateur",
      selected: actor,
      set: setActor,
      options: withDistinctLabels(
        options.actors.map(({ id, currentName, isActive }) => ({
          value: id,
          label: isActive ? currentName : `${currentName} · ${t("Désactivé")}`,
        }))
      ),
    },
    {
      id: "audit-operation",
      label: "Opération",
      selected: operation,
      set: setOperation,
      options: withDistinctLabels(
        options.operations.map((value) => ({
          value,
          label: auditOperationLabel(value, t),
        }))
      ),
    },
    {
      id: "audit-module",
      label: "Module",
      selected: module,
      set: setModule,
      options: options.entityTypes.map((value) => ({
        value,
        label: auditModuleLabel(value, t),
      })),
    },
  ]

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
        {t("Journal d’audit")}
      </h1>
      <p className="text-sm text-muted-foreground">
        {t(
          "Les événements sont consultables en lecture seule. Les noms et les rôles sont ceux des comptes actuels."
        )}
      </p>
      <div className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="audit-query">{t("Rechercher")}</Label>
          <Input
            id="audit-query"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
          />
        </div>
        {selects.map((field) => (
          <div key={field.id} className="space-y-2">
            <Label htmlFor={field.id}>{t(field.label)}</Label>
            <select
              id={field.id}
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={field.selected}
              disabled={filtersQuery.status !== "ready"}
              onChange={(event) => {
                field.set(event.target.value)
                setPage(1)
              }}
            >
              <option value="">{t("Tous")}</option>
              {field.options.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        ))}
        {[
          { id: "audit-from", label: "Du", value: from, set: setFrom },
          { id: "audit-to", label: "Au", value: to, set: setTo },
        ].map((field) => (
          <div key={field.id} className="space-y-2">
            <Label htmlFor={field.id}>{t(field.label)}</Label>
            <Input
              id={field.id}
              type="date"
              value={field.value}
              onChange={(event) => {
                field.set(event.target.value)
                setPage(1)
              }}
            />
          </div>
        ))}
      </div>
      {filtersQuery.status === "error" && (
        <ApiFeedback error={filtersQuery.error} retry={filtersQuery.retry} />
      )}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {[
                "Date et heure",
                "Utilisateur",
                "Rôle",
                "Opération",
                "Module",
                "Référence ou identifiant",
                "Détails",
              ].map((heading) => (
                <TableHead key={heading} className="text-start">
                  {t(heading)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((event) => (
              <TableRow key={event.id}>
                <TableCell>
                  <time dateTime={event.occurredAt}>
                    {new Date(event.occurredAt).toLocaleString(lang, {
                      timeZone: auditTimeZone,
                    })}
                  </time>
                </TableCell>
                <TableCell>{auditActorName(event, t)}</TableCell>
                <TableCell>{auditActorRole(event, t)}</TableCell>
                <TableCell title={event.operation}>
                  {auditOperationLabel(event.operation, t)}
                </TableCell>
                <TableCell title={event.entityType}>
                  {auditModuleLabel(event.entityType, t)}
                </TableCell>
                <TableCell>
                  <code className="text-xs">{event.entityId}</code>
                </TableCell>
                <TableCell className="whitespace-normal">
                  {event.details
                    ? auditDetailLines(event.details, t).map((line) => (
                        <div key={line.key} className="break-words">
                          <span className="text-muted-foreground">
                            {line.label}
                          </span>
                          {" · "}
                          {line.value}
                        </div>
                      ))
                    : "—"}
                </TableCell>
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-muted-foreground"
                >
                  {invalidPeriod ? (
                    <p role="alert">{t("Choisissez une période valide.")}</p>
                  ) : results.status === "error" ? (
                    <ApiFeedback error={results.error} retry={results.retry} />
                  ) : results.status === "loading" ? (
                    <p role="status">{t("Chargement…")}</p>
                  ) : (
                    t("Aucun événement d’audit.")
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span role="status">
          {t("Page {page} sur {total}", { page: current, total })}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!data || current === 1}
            onClick={() => setPage(current - 1)}
          >
            {t("Précédent")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!data || current === total}
            onClick={() => setPage(current + 1)}
          >
            {t("Suivant")}
          </Button>
        </div>
      </div>
    </main>
  )
}
