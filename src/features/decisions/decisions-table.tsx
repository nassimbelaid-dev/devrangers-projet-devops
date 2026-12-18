"use client"

import { useCallback, useDeferredValue, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { civilDate } from "@/features/meetings/meeting-display"
import { useUiText } from "@/features/ui-text"
import { Eye } from "lucide-react"

import type { DecisionDto } from "@/lib/api/decisions"

import { listDecisions } from "@/lib/api/decisions"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { DecisionBadge } from "./decision-badge"

export function DecisionsTable({
  meetingId,
  status,
  search,
  revision,
  view,
}: {
  meetingId?: string
  status?: DecisionDto["status"]
  search: string
  revision: number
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

  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            {[
              "Référence",
              "Décision",
              "Réunion",
              "Date",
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
                colSpan={6}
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
