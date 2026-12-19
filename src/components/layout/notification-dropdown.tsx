"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { NotificationIcon } from "@/features/notifications/notification-icon"
import { useNotifications } from "@/features/notifications/notification-provider"
import {
  categoryLabels,
  formatNotificationDate,
  notificationHref,
  notificationMessage,
  notificationTitle,
} from "@/features/notifications/utils"
import { useUiText } from "@/features/ui-text"
import { Bell, CheckCheck, ExternalLink, Inbox } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"

import {
  markAllNotificationsRead,
  updateNotification,
} from "@/lib/api/notifications"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ApiFeedback } from "@/components/auth/api-feedback"

export function NotificationDropdown({
  dictionary: _dictionary,
}: {
  dictionary: DictionaryType
}) {
  const t = useUiText()
  const { summary, pending, mutationError, refresh, mutate } =
    useNotifications()
  const [open, setOpen] = useState(false)
  const lang = usePathname().split("/").filter(Boolean)[0] || "en"
  const router = useRouter()
  const recent = summary.status === "ready" ? summary.data.recent : []
  const unreadCount = summary.status === "ready" ? summary.data.unreadCount : 0

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) refresh()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-xl"
          aria-label={`${_dictionary.navigation.notification.notifications}, ${unreadCount} ${_dictionary.navigation.notification.unread}`}
        >
          <Bell className="size-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white"
              aria-live="polite"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(380px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl p-0 shadow-lg"
      >
        <div className="flex items-center justify-between gap-3 border-b px-4 py-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {_dictionary.navigation.notification.notifications}
            </p>
            <p className="text-xs text-muted-foreground">
              {unreadCount
                ? `${unreadCount} ${_dictionary.navigation.notification.unread}`
                : summary.status === "ready"
                  ? _dictionary.navigation.notification.allUpToDate
                  : null}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void mutate(markAllNotificationsRead)}
            disabled={!unreadCount || pending}
            className="gap-1.5 text-xs"
          >
            <CheckCheck className="size-3.5" />{" "}
            {_dictionary.navigation.notification.markAllRead}
          </Button>
        </div>
        <div className="max-h-[min(420px,65vh)] overflow-y-auto">
          {mutationError != null && <ApiFeedback error={mutationError} />}
          {summary.status === "error" ? (
            <ApiFeedback error={summary.error} retry={summary.retry} />
          ) : summary.status === "loading" ? (
            <p
              role="status"
              className="px-6 py-10 text-center text-sm text-muted-foreground"
            >
              {t("Chargement…")}
            </p>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-10 text-center text-sm text-muted-foreground">
              <Inbox className="size-7 opacity-60" />{" "}
              {_dictionary.navigation.notification.empty}
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {recent.map((item) => {
                const href =
                  notificationHref(item.target, lang) ??
                  `/${lang}/notifications`
                return (
                  <li key={item.id}>
                    <Link
                      href={href}
                      onClick={async (event) => {
                        if (item.readAt) {
                          setOpen(false)
                          return
                        }
                        if (
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        ) {
                          void mutate(() =>
                            updateNotification(item.id, { read: true })
                          )
                          return
                        }
                        event.preventDefault()
                        if (
                          await mutate(() =>
                            updateNotification(item.id, { read: true })
                          )
                        ) {
                          setOpen(false)
                          router.push(href)
                        }
                      }}
                      className={`flex gap-3 px-4 py-3.5 transition-colors hover:bg-accent/65 focus-visible:bg-accent ${item.readAt ? "" : "bg-indigo-500/[0.055]"}`}
                    >
                      <NotificationIcon kind={item.kind} />
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex items-start justify-between gap-3">
                          <span className="line-clamp-1 text-xs font-medium text-muted-foreground">
                            {t(categoryLabels[item.category])}
                          </span>
                          {!item.readAt && (
                            <span
                              className="mt-1 size-2 shrink-0 rounded-full bg-indigo-500"
                              aria-label={
                                _dictionary.navigation.notification.unread
                              }
                            />
                          )}
                        </span>
                        <span className="block text-sm font-medium leading-5">
                          {notificationTitle(item, t)}
                        </span>
                        <span className="block line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {notificationMessage(item, t)}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {formatNotificationDate(item.createdAt, lang)}
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="border-t p-2">
          <Button
            variant="ghost"
            className="w-full gap-2 text-indigo-600 dark:text-indigo-400"
            asChild
          >
            <Link
              href={`/${lang}/notifications`}
              onClick={() => setOpen(false)}
            >
              {_dictionary.navigation.notification.seeAllNotifications}{" "}
              <ExternalLink className="size-3.5" />
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
