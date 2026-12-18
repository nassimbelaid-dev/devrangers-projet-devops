"use client"

import { useCallback, useState } from "react"
import { usePathname } from "next/navigation"
import {
  Archive,
  ArchiveRestore,
  Bell,
  CheckCheck,
  Inbox,
  RotateCcw,
  Search,
} from "lucide-react"

import type { NotificationDto } from "@/lib/api/notifications"

import {
  getNotification,
  listNotificationView,
  listNotifications,
  markAllNotificationsRead,
  updateNotification,
} from "@/lib/api/notifications"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { useUiText } from "../ui-text"
import { NotificationDetails } from "./notification-details"
import { NotificationIcon } from "./notification-icon"
import { useNotifications } from "./notification-provider"
import {
  categoryLabels,
  formatNotificationDate,
  notificationHref,
  notificationMessage,
  notificationTitle,
} from "./utils"

type NotificationTab = "toutes" | "non-lues" | "archivees"
type CategoryFilter = NotificationDto["category"] | "tous"
const kinds = Object.keys(categoryLabels) as NotificationDto["category"][]
const tabs: { value: NotificationTab; label: string }[] = [
  { value: "toutes", label: "Toutes" },
  { value: "non-lues", label: "Non lues" },
  { value: "archivees", label: "Archives" },
]

function Count({ title, value }: { title: string; value: number | undefined }) {
  return (
    <div className="space-y-2 px-2 sm:px-4">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
        {value ?? "—"}
      </p>
    </div>
  )
}

export function NotificationsClient() {
  const t = useUiText()
  const { summary, revision, pending, mutationError, mutate } =
    useNotifications()
  const [tab, setTab] = useState<NotificationTab>("toutes")
  const [kindFilter, setKindFilter] = useState<CategoryFilter>("tous")
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const locale = usePathname().split("/").filter(Boolean)[0] || "en"

  const inArchives = tab === "archivees"
  const loadView = useCallback(
    async (signal: AbortSignal) => {
      const [list, other] = await Promise.all([
        listNotificationView(inArchives ? "archived" : "inbox", signal),
        listNotifications(
          { view: inArchives ? "inbox" : "archived", pageSize: 1 },
          signal
        ),
      ])
      return {
        items: list.items,
        active: inArchives ? other.page.total : list.total,
        archived: inArchives ? list.total : other.page.total,
      }
    },
    [inArchives]
  )
  const list = useApiQuery(loadView, revision, true)
  const loadDetail = useCallback(
    (signal: AbortSignal) =>
      selectedId ? getNotification(selectedId, signal) : Promise.resolve(null),
    [selectedId]
  )
  const detail = useApiQuery(loadDetail, revision, true)
  const selected = detail.status === "ready" ? detail.data : null

  const unread =
    summary.status === "ready" ? summary.data.unreadCount : undefined
  const results = list.status === "ready" ? list.data : undefined
  const search = query.trim().toLocaleLowerCase(locale)
  const visible =
    results?.items.filter(
      (item) =>
        (tab !== "non-lues" || !item.readAt) &&
        (kindFilter === "tous" || item.category === kindFilter) &&
        (!search ||
          [
            notificationTitle(item, t),
            notificationMessage(item, t),
            item.senderName,
          ]
            .join(" ")
            .toLocaleLowerCase(locale)
            .includes(search))
    ) ?? []

  function setRead(id: string, read: boolean) {
    void mutate(() => updateNotification(id, { read }))
  }

  function openDetails(item: NotificationDto) {
    setSelectedId(item.id)
    if (!item.readAt) setRead(item.id, true)
  }

  async function toggleArchive(id: string, archived: boolean) {
    if (await mutate(() => updateNotification(id, { archived }))) {
      setSelectedId((current) => (current === id ? null : current))
    }
  }

  function reset() {
    setQuery("")
    setKindFilter("tous")
    setTab("toutes")
    setSelectedId(null)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 md:px-8 md:py-9">
      <header className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t("Comité scientifique")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {t("Centre de notifications")}
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">
            {t(
              "Retrouvez les convocations, rappels, échéances des actions et avis de décisions du comité."
            )}
          </p>
        </div>
      </header>

      <section
        aria-label={t("Résumé des notifications")}
        className="grid grid-cols-3 divide-x border-y py-7"
      >
        <Count title={t("Actives")} value={results?.active} />
        <Count title={t("Non lues")} value={unread} />
        <Count title={t("Archivées")} value={results?.archived} />
      </section>

      <section className="space-y-7" aria-labelledby="inbox-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2
              id="inbox-title"
              className="text-lg font-semibold tracking-tight"
            >
              {t("Boîte de réception")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("Consultez et classez les dernières notifications.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void mutate(markAllNotificationsRead)}
              disabled={!unread || pending}
            >
              <CheckCheck className="mr-2 size-4" aria-hidden="true" />{" "}
              {t("Tout marquer lu")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={reset}
              title={t("Réinitialiser les filtres")}
            >
              <RotateCcw className="mr-2 size-4" aria-hidden="true" />{" "}
              {t("Réinitialiser les filtres")}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div
            role="tablist"
            aria-label={t("État des notifications")}
            className="flex max-w-full gap-1 overflow-x-auto border-b"
          >
            {tabs.map((entry) => (
              <button
                key={entry.value}
                type="button"
                role="tab"
                aria-selected={tab === entry.value}
                onClick={() => setTab(entry.value)}
                className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                  tab === entry.value
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t(entry.label)}
                {entry.value === "non-lues" && Boolean(unread) && (
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-foreground">
                    {unread}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="flex w-full flex-col gap-3 sm:flex-row lg:max-w-xl">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Rechercher une notification...")}
                aria-label={t("Rechercher une notification")}
                className="pl-9"
              />
            </div>
            <Select
              value={kindFilter}
              onValueChange={(value) => setKindFilter(value as CategoryFilter)}
            >
              <SelectTrigger
                aria-label={t("Filtrer par type")}
                className="w-full sm:w-48"
              >
                <SelectValue placeholder={t("Tous les types")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tous">{t("Tous les types")}</SelectItem>
                {kinds.map((kind) => (
                  <SelectItem value={kind} key={kind}>
                    {t(categoryLabels[kind])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div aria-live="polite" className="min-h-64">
          {summary.status === "error" && (
            <ApiFeedback error={summary.error} retry={summary.retry} />
          )}
          {mutationError != null && !selected && (
            <ApiFeedback error={mutationError} />
          )}
          {selectedId && detail.status === "error" && (
            <ApiFeedback error={detail.error} retry={detail.retry} />
          )}
          {(list.status === "loading" ||
            (selectedId && detail.status === "loading")) && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("Chargement…")}
            </p>
          )}
          {list.status === "error" && (
            <ApiFeedback error={list.error} retry={list.retry} />
          )}
          {results && (
            <p className="mb-3 text-xs text-muted-foreground">
              {t(
                visible.length > 1
                  ? "{count} notifications affichées"
                  : "{count} notification affichée",
                { count: visible.length }
              )}
            </p>
          )}
          {results &&
            (visible.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 border-y px-5 py-16 text-center">
                <Inbox
                  className="size-8 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <p className="font-medium">
                  {t("Aucune notification à afficher")}
                </p>
                <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                  {t("Modifiez les filtres ou consultez un autre onglet.")}
                </p>
                <Button variant="outline" size="sm" onClick={reset}>
                  {t("Réinitialiser les filtres")}
                </Button>
              </div>
            ) : (
              <ul className="divide-y border-y">
                {visible.map((item) => (
                  <li
                    key={item.id}
                    className="group flex items-start gap-4 px-1 py-5 transition-colors hover:bg-muted/20 sm:px-3 sm:py-6"
                  >
                    <NotificationIcon kind={item.kind} />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t(categoryLabels[item.category])}
                        </span>
                        {item.priority === "IMPORTANTE" && (
                          <span className="text-xs font-medium text-foreground/80">
                            {t("À surveiller")}
                          </span>
                        )}
                        {!item.readAt && !item.archivedAt && (
                          <span
                            className="size-2 rounded-full bg-foreground"
                            aria-label={t("Non lue")}
                            title={t("Non lue")}
                          />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openDetails(item)}
                        disabled={pending}
                        className={`block w-full text-left text-sm tracking-tight hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-base ${!item.readAt ? "font-semibold" : "font-medium"}`}
                      >
                        {notificationTitle(item, t)}
                      </button>
                      <p className="text-sm leading-6 text-muted-foreground">
                        {notificationMessage(item, t)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatNotificationDate(item.createdAt, locale)}
                        {item.senderName && ` · ${t(item.senderName)}`}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      onClick={() =>
                        void toggleArchive(item.id, !item.archivedAt)
                      }
                      disabled={pending}
                      title={t(
                        item.archivedAt
                          ? "Restaurer la notification"
                          : "Archiver la notification"
                      )}
                      aria-label={t("{action} : {title}", {
                        action: t(item.archivedAt ? "Restaurer" : "Archiver"),
                        title: item.title,
                      })}
                    >
                      {item.archivedAt ? (
                        <ArchiveRestore className="size-4" />
                      ) : (
                        <Archive className="size-4" />
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </section>

      <div className="flex items-start gap-3 border-t pt-6 text-sm text-muted-foreground">
        <Bell className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="leading-6">
          {t("Les notifications et les rappels sont envoyés dans cet espace.")}
        </p>
      </div>

      <NotificationDetails
        notification={selected}
        locale={locale}
        href={notificationHref(selected?.target ?? null, locale)}
        pending={pending}
        error={mutationError}
        onClose={() => setSelectedId(null)}
        onToggleRead={setRead}
        onToggleArchive={toggleArchive}
      />
    </div>
  )
}
