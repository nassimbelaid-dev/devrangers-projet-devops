"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { useUiText } from "@/features/ui-text"

import { listDecisionNotices } from "@/lib/api/decisions"
import { listAgendaNotices } from "@/lib/api/meeting-agenda"
import { listMeetingNotices } from "@/lib/api/meetings"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ApiFeedback } from "@/components/auth/api-feedback"

const notices = {
  meetings: {
    load: listMeetingNotices,
    title: "Convocations et avis des réunions",
    empty: "Aucun avis de réunion.",
    path: "/meetings?meeting=",
    link: "Détails de la réunion",
  },
  agenda: {
    load: listAgendaNotices,
    title: "Avis d’ordre du jour",
    empty: "Aucun avis d’ordre du jour.",
    path: "/agenda?proposal=",
    link: "Voir la proposition",
  },
  decisions: {
    load: listDecisionNotices,
    title: "Avis de décision",
    empty: "Aucun avis de décision.",
    path: "/actions?decision=",
    link: "Voir la décision",
  },
}

export function PersonalNotices({
  locale,
  scope,
}: {
  locale: string
  scope: keyof typeof notices
}) {
  const t = useUiText()
  const [page, setPage] = useState(1)
  const section = notices[scope]
  const load = useCallback(
    (signal: AbortSignal) => section.load(page, signal),
    [section, page]
  )
  const query = useApiQuery(load)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(section.title)}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.status === "loading" && (
          <p role="status" className="text-sm">
            {t("Chargement…")}
          </p>
        )}
        {query.status === "error" && (
          <ApiFeedback error={query.error} retry={query.retry} />
        )}
        {query.status === "ready" && (
          <>
            {!query.data.data.length && (
              <p className="text-sm text-muted-foreground">
                {t(section.empty)}
              </p>
            )}
            {query.data.data.map((notice) => (
              <article
                key={notice.id}
                className="space-y-2 rounded-lg border p-3 text-sm"
              >
                <p className="break-words font-medium">{notice.title}</p>
                <p className="break-words text-muted-foreground">
                  {notice.detail}
                </p>
                <time dateTime={notice.createdAt} className="block text-xs">
                  {new Date(notice.createdAt).toLocaleString(locale, {
                    timeZone: "Africa/Algiers",
                  })}
                </time>
                {notice.targetId && (
                  <Link
                    className="text-primary underline"
                    href={`/${locale}${section.path}${notice.targetId}`}
                  >
                    {t(section.link)}
                  </Link>
                )}
              </article>
            ))}
            {(page > 1 || query.data.page.total > query.data.page.size) && (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t("Précédent")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    page * query.data.page.size >= query.data.page.total
                  }
                  onClick={() => setPage(page + 1)}
                >
                  {t("Suivant")}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
