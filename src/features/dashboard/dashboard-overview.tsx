"use client"

import Link from "next/link"
import { actionStatusLabels } from "@/features/decisions/action-labels"
import { useNotifications } from "@/features/notifications/notification-provider"
import {
  notificationMessage,
  notificationTitle,
} from "@/features/notifications/utils"
import { useUiText } from "@/features/ui-text"
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardList,
  Clock3,
  FolderOpen,
  ListChecks,
  MapPin,
  Plus,
  Sparkles,
  UsersRound,
  Vote,
} from "lucide-react"

import type { ActionDto } from "@/lib/api/actions"
import type { MeetingSummaryDto } from "@/lib/api/meetings"
import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { listAllActions } from "@/lib/api/actions"
import { listDecisions } from "@/lib/api/decisions"
import { listMeetings } from "@/lib/api/meetings"

import { useApiQuery } from "@/hooks/use-api-query"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { frenchDate, loadDashboardMemberCount } from "./dashboard-data"

type DashboardProps = { lang: string }
type Tone = "blue" | "amber" | "emerald" | "violet"

const metricTones: Record<
  Tone,
  { surface: string; icon: string; detail: string }
> = {
  blue: {
    surface: "bg-blue-50 dark:bg-blue-950/35",
    icon: "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300",
    detail: "text-blue-700 dark:text-blue-300",
  },
  amber: {
    surface: "bg-amber-50 dark:bg-amber-950/30",
    icon: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300",
    detail: "text-amber-700 dark:text-amber-300",
  },
  emerald: {
    surface: "bg-emerald-50 dark:bg-emerald-950/30",
    icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300",
    detail: "text-emerald-700 dark:text-emerald-300",
  },
  violet: {
    surface: "bg-violet-50 dark:bg-violet-950/30",
    icon: "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300",
    detail: "text-violet-700 dark:text-violet-300",
  },
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  tone,
  href,
}: {
  title: string
  value: number | string
  description: string
  icon: LucideIcon
  tone: Tone
  href: string
}) {
  const styles = metricTones[tone]

  return (
    <Link
      href={href}
      className={`group flex min-w-0 flex-col justify-between gap-7 rounded-2xl border border-border/60 p-5 transition-all hover:-translate-y-0.5 hover:shadow-sm sm:p-6 ${styles.surface}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-foreground/80">{title}</span>
        <span
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${styles.icon}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <div>
        <p className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs leading-5 text-muted-foreground">
            {description}
          </span>
          <ArrowUpRight
            className={`h-4 w-4 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${styles.detail}`}
            aria-hidden="true"
          />
        </div>
      </div>
    </Link>
  )
}

function SectionHeading({
  title,
  hint,
  href,
  linkLabel,
}: {
  title: string
  hint?: string
  href?: string
  linkLabel?: string
}) {
  const t = useUiText()
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
          {title}
        </h2>
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 transition-colors hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
        >
          {linkLabel ?? t("Voir tout")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  )
}

function Panel({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-border/70 bg-card p-5 sm:p-7 ${className}`}
    >
      {children}
    </section>
  )
}

function loadUpcomingMeetings(signal: AbortSignal) {
  const from = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Africa/Algiers",
  })
  return listMeetings({ from, status: "PLANNED", pageSize: 3 }, signal)
}

function MeetingList({
  lang,
  meetings,
  feedback,
}: DashboardProps & {
  meetings?: MeetingSummaryDto[]
  feedback?: ReactNode
}) {
  const t = useUiText()
  return (
    <Panel>
      <SectionHeading
        title={t("Réunions planifiées")}
        hint={t("Les prochaines réunions planifiées")}
        href={`/${lang}/meetings`}
      />
      {feedback}
      {meetings?.length === 0 && (
        <p className="py-8 text-sm text-muted-foreground">
          {t("Aucune réunion planifiée.")}
        </p>
      )}
      {meetings && meetings.length > 0 && (
        <div className="divide-y divide-border/70">
          {meetings.map((meeting) => {
            const [year, month, day] = meeting.meetingDate.split("-")
            return (
              <Link
                key={meeting.id}
                href={`/${lang}/meetings?meeting=${meeting.id}`}
                className="group flex items-center gap-4 py-4 first:pt-0 last:pb-0 sm:gap-5"
              >
                <div className="flex h-[62px] w-[60px] shrink-0 flex-col items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  <span className="text-2xl font-semibold leading-none tabular-nums">
                    {day}
                  </span>
                  <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider">
                    {frenchDate(`${year}-${month}-${day}`, {
                      month: "short",
                    }).replace(/[0-9.\s]/g, "")}
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="line-clamp-2 text-sm font-semibold text-foreground group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                    {meeting.title}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {meeting.startTime} – {meeting.endTime}
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{meeting.location}</span>
                    </span>
                  </p>
                </div>
                <ChevronRight
                  className="hidden h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-1 sm:block"
                  aria-hidden="true"
                />
              </Link>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

function ActionBreakdown({
  lang,
  actions,
  feedback,
}: DashboardProps & {
  actions: ActionDto[] | undefined
  feedback: ReactNode
}) {
  const t = useUiText()
  const dashboardActionTotal = actions?.length ?? 0
  const dashboardActionCounts = {
    todo: actions?.filter(({ status }) => status === "TODO").length ?? 0,
    inProgress:
      actions?.filter(({ status }) => status === "IN_PROGRESS").length ?? 0,
    done: actions?.filter(({ status }) => status === "DONE").length ?? 0,
  }
  const total = dashboardActionTotal || 1
  const items = [
    {
      label: t("À faire"),
      value: dashboardActionCounts.todo,
      color: "bg-amber-400",
      text: "text-amber-600 dark:text-amber-400",
    },
    {
      label: t("En cours"),
      value: dashboardActionCounts.inProgress,
      color: "bg-blue-500",
      text: "text-blue-600 dark:text-blue-400",
    },
    {
      label: t("Terminées"),
      value: dashboardActionCounts.done,
      color: "bg-emerald-500",
      text: "text-emerald-600 dark:text-emerald-400",
    },
  ]

  return (
    <Panel>
      <SectionHeading
        title={t("Avancement des actions")}
        hint={t("Répartition par statut")}
        href={`/${lang}/actions`}
        linkLabel={t("Kanban")}
      />
      {feedback ?? (
        <>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-4xl font-semibold tabular-nums text-foreground">
                {dashboardActionTotal}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("actions au total")}
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("{percent} % terminées", {
                percent: Math.round((dashboardActionCounts.done / total) * 100),
              })}
            </div>
          </div>
          <div
            className="mt-7 flex h-3 w-full overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={t(
              "Actions : {todo} à faire, {progress} en cours et {done} terminées",
              {
                todo: dashboardActionCounts.todo,
                progress: dashboardActionCounts.inProgress,
                done: dashboardActionCounts.done,
              }
            )}
          >
            {items.map((item) => (
              <div
                key={item.label}
                style={{ width: `${(item.value / total) * 100}%` }}
                className={`${item.color} h-full first:rounded-l-full last:rounded-r-full`}
              />
            ))}
          </div>
          <div className="mt-6 space-y-3">
            {items.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3"
              >
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                  {item.label}
                </span>
                <span
                  className={`text-sm font-semibold tabular-nums ${item.text}`}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  )
}

function PriorityActions({
  lang,
  actions,
  feedback,
}: DashboardProps & {
  actions: ActionDto[]
  feedback: ReactNode
}) {
  const t = useUiText()
  return (
    <Panel>
      <SectionHeading
        title={t("Actions à suivre")}
        hint={t("Les prochaines échéances à suivre")}
        href={`/${lang}/actions`}
      />
      {feedback ?? (
        <div className="divide-y divide-border/70">
          {actions.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("Aucune action trouvée.")}
            </p>
          )}
          {actions.map((action) => (
            <Link
              key={action.id}
              href={`/${lang}/actions?action=${encodeURIComponent(action.id)}`}
              className="group flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${action.overdue ? "bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400" : "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300"}`}
                >
                  {action.overdue ? (
                    <Clock3 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <CircleDot className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="line-clamp-2 text-sm font-medium text-foreground group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                    {action.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {action.assignee.fullName} ·{" "}
                    {t(actionStatusLabels[action.status])}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                <span className="text-xs font-medium tabular-nums text-foreground">
                  {frenchDate(action.dueDate)}
                </span>
                <span
                  className={`text-[11px] ${action.overdue ? "font-medium text-rose-600 dark:text-rose-400" : "text-muted-foreground"}`}
                >
                  {action.overdue
                    ? t("En retard")
                    : action.priority === "HIGH"
                      ? t("Priorité haute")
                      : t("À suivre")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Panel>
  )
}

async function loadDecisionCounts(signal: AbortSignal) {
  const [adopted, pending, rejected] = await Promise.all(
    (["ADOPTED", "PENDING", "REJECTED"] as const).map((status) =>
      listDecisions({ status, pageSize: 1 }, signal)
    )
  )
  return {
    adopted: adopted.page.total,
    pending: pending.page.total,
    rejected: rejected.page.total,
  }
}

function DecisionBreakdown({
  lang,
  dashboardDecisionCounts,
}: DashboardProps & {
  dashboardDecisionCounts: Awaited<ReturnType<typeof loadDecisionCounts>>
}) {
  const t = useUiText()
  const dashboardDecisionTotal = Object.values(dashboardDecisionCounts).reduce(
    (total, count) => total + count,
    0
  )
  const total = dashboardDecisionTotal || 1
  const adopted = (dashboardDecisionCounts.adopted / total) * 360
  const pending = adopted + (dashboardDecisionCounts.pending / total) * 360
  const background = dashboardDecisionTotal
    ? `conic-gradient(#10b981 0deg ${adopted}deg, #fbbf24 ${adopted}deg ${pending}deg, #fb7185 ${pending}deg 360deg)`
    : "hsl(var(--muted))"

  return (
    <Panel>
      <SectionHeading
        title={t("Décisions du comité")}
        hint={t("Bilan des décisions enregistrées")}
        href={`/${lang}/actions?view=decisions`}
        linkLabel={t("Décisions")}
      />
      <div className="flex flex-wrap items-center justify-center gap-7 py-2 sm:flex-nowrap">
        <div
          className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
          style={{ background }}
          role="img"
          aria-label={t(
            "{adopted} décisions adoptées, {pending} en attente, {rejected} rejetées",
            {
              adopted: dashboardDecisionCounts.adopted,
              pending: dashboardDecisionCounts.pending,
              rejected: dashboardDecisionCounts.rejected,
            }
          )}
        >
          <div className="flex h-[122px] w-[122px] flex-col items-center justify-center rounded-full bg-card">
            <span className="text-3xl font-semibold tabular-nums text-foreground">
              {dashboardDecisionTotal}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {t("décisions")}
            </span>
          </div>
        </div>
        <div className="min-w-[148px] flex-1 space-y-4">
          {[
            {
              name: t("Adoptées"),
              count: dashboardDecisionCounts.adopted,
              dot: "bg-emerald-500",
            },
            {
              name: t("En attente"),
              count: dashboardDecisionCounts.pending,
              dot: "bg-amber-400",
            },
            {
              name: t("Rejetées"),
              count: dashboardDecisionCounts.rejected,
              dot: "bg-rose-400",
            },
          ].map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                {item.name}
              </span>
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  )
}

function RecentActivity({
  lang,
  notices,
}: DashboardProps & {
  notices: ReturnType<typeof useNotifications>["summary"]
}) {
  const t = useUiText()
  return (
    <Panel>
      <SectionHeading
        title={t("Activité récente")}
        hint={t("Dernières notifications")}
        href={`/${lang}/notifications`}
      />
      {notices.status === "loading" && <p role="status">{t("Chargement…")}</p>}
      {notices.status === "error" && (
        <ApiFeedback error={notices.error} retry={notices.retry} />
      )}
      {notices.status === "ready" && notices.data.recent.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("Aucun avis personnel.")}
        </p>
      )}
      <div className="divide-y divide-border/70">
        {notices.status === "ready" &&
          notices.data.recent.slice(0, 3).map((notification) => {
            const kindColor =
              notification.category === "MEETINGS"
                ? "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                : notification.category === "DECISIONS"
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
            const Icon =
              notification.category === "MEETINGS"
                ? CalendarDays
                : notification.category === "DECISIONS"
                  ? CheckCircle2
                  : Bell
            return (
              <Link
                key={notification.id}
                href={`/${lang}/notifications`}
                className="group flex items-start gap-3 py-4 first:pt-0 last:pb-0"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${kindColor}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="line-clamp-1 text-sm font-medium text-foreground group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                    {notificationTitle(notification, t)}
                  </p>
                  <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                    {notificationMessage(notification, t)}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {frenchDate(notification.createdAt)}
                </span>
              </Link>
            )
          })}
      </div>
    </Panel>
  )
}

function QuickAccess({ lang }: DashboardProps) {
  const t = useUiText()
  const routes: {
    name: string
    label: string
    href: string
    icon: LucideIcon
    tone: string
  }[] = [
    {
      name: t("Ordres du jour"),
      label: t("Propositions et validations"),
      href: "/agenda",
      icon: ClipboardList,
      tone: "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
    },
    {
      name: t("Membres"),
      label: t("Annuaire et mandats"),
      href: "/members",
      icon: UsersRound,
      tone: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300",
    },
    {
      name: t("Documents"),
      label: t("PV et rapports"),
      href: "/documents",
      icon: FolderOpen,
      tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    },
    {
      name: t("Votes"),
      label: t("Scrutins et résultats"),
      href: "/votes",
      icon: Vote,
      tone: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    },
  ]

  return (
    <Panel>
      <SectionHeading
        title={t("Accès rapides")}
        hint={t("Retrouver les principaux espaces du comité")}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {routes.map(({ name, label, href, icon: Icon, tone }) => (
          <Link
            key={href}
            href={`/${lang}${href}`}
            className="group flex min-w-0 items-start gap-3 rounded-xl border border-border/70 p-3.5 transition-colors hover:border-indigo-200 hover:bg-muted/30 dark:hover:border-indigo-800"
          >
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block text-sm font-medium text-foreground">
                {name}
              </span>
              <span className="block text-xs leading-4 text-muted-foreground">
                {label}
              </span>
            </span>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
    </Panel>
  )
}

export function DashboardOverview({ lang }: DashboardProps) {
  const t = useUiText()
  const members = useApiQuery(loadDashboardMemberCount)
  const { summary: notices } = useNotifications()
  const upcoming = useApiQuery(loadUpcomingMeetings)
  const decisions = useApiQuery(loadDecisionCounts)
  const totalDecisions =
    decisions.status === "ready"
      ? Object.values(decisions.data).reduce((total, count) => total + count, 0)
      : null
  const actionQuery = useApiQuery(listAllActions)
  const actions = actionQuery.status === "ready" ? actionQuery.data : undefined
  const openActions = actions?.filter((action) => action.status !== "DONE")
  const actionFeedback =
    actionQuery.status === "loading" ? (
      <p role="status">{t("Chargement…")}</p>
    ) : actionQuery.status === "error" ? (
      <ApiFeedback error={actionQuery.error} retry={actionQuery.retry} />
    ) : undefined

  const stats: {
    title: string
    value: number | string
    description: string
    icon: LucideIcon
    tone: Tone
    href: string
  }[] = [
    {
      title: t("Réunions planifiées"),
      value: upcoming.status === "ready" ? upcoming.data.page.total : "—",
      description: t("Les prochaines réunions planifiées"),
      icon: CalendarDays,
      tone: "blue",
      href: `/${lang}/meetings`,
    },
    {
      title: t("Actions à suivre"),
      value: openActions?.length ?? "—",
      description: t("À faire ou en cours"),
      icon: ListChecks,
      tone: "amber",
      href: `/${lang}/actions`,
    },
    {
      title: t("Décisions adoptées"),
      value: decisions.status === "ready" ? decisions.data.adopted : "—",
      description:
        totalDecisions === null
          ? t("Décisions du comité")
          : t("Parmi {count} décisions", { count: totalDecisions }),
      icon: CheckCircle2,
      tone: "emerald",
      href: `/${lang}/actions?view=decisions`,
    },
    {
      title: t("Avis personnels"),
      value: notices.status === "ready" ? notices.data.unreadCount : "—",
      description: t("Notifications non lues"),
      icon: Bell,
      tone: "violet",
      href: `/${lang}/notifications`,
    },
  ]

  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-7 px-4 py-7 sm:space-y-8 sm:px-6 sm:py-9 xl:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
            {t("Département d'informatique")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t("Tableau de bord")}
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            {t(
              "Vue d'ensemble des réunions, décisions et actions du comité scientifique."
            )}
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-300">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Activité du comité")}
        </span>
      </header>

      <div className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50 px-6 py-7 text-slate-900 sm:px-8 sm:py-8 dark:from-slate-900 dark:to-slate-800 dark:text-slate-100">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-28 -z-10 h-72 w-72 rounded-full border-[45px] border-indigo-200/30 dark:border-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 right-32 -z-10 h-64 w-64 rounded-full bg-indigo-200/20 dark:bg-white/5"
        />
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-800 dark:bg-slate-800 dark:text-indigo-200">
              <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Espace du comité scientifique")}
            </div>
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {t("Pilotez les activités du comité en un seul endroit.")}
            </h2>
            <p className="max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              {t(
                "Consultez les réunions à venir, suivez les décisions et gardez un œil sur les actions prioritaires."
              )}
            </p>
          </div>
          <Link
            href={`/${lang}/meetings`}
            className="inline-flex h-10 w-fit shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-100 dark:bg-slate-700 dark:text-indigo-200 dark:hover:bg-slate-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("Gérer les réunions")}
          </Link>
        </div>
      </div>

      <section
        aria-label={t("Indicateurs principaux")}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {stats.map((stat) => (
          <MetricCard key={stat.title} {...stat} />
        ))}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <MeetingList
            lang={lang}
            meetings={
              upcoming.status === "ready" ? upcoming.data.data : undefined
            }
            feedback={
              upcoming.status === "loading" ? (
                <p role="status">{t("Chargement…")}</p>
              ) : upcoming.status === "error" ? (
                <ApiFeedback error={upcoming.error} retry={upcoming.retry} />
              ) : undefined
            }
          />
        </div>
        <div className="lg:col-span-5">
          <ActionBreakdown
            lang={lang}
            actions={actions}
            feedback={actionFeedback}
          />
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <PriorityActions
            lang={lang}
            actions={
              openActions
                ?.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                .slice(0, 4) ?? []
            }
            feedback={actionFeedback}
          />
        </div>
        <div className="lg:col-span-5">
          {decisions.status === "ready" && (
            <DecisionBreakdown
              lang={lang}
              dashboardDecisionCounts={decisions.data}
            />
          )}
          {decisions.status === "loading" && (
            <Panel>
              <p role="status">{t("Chargement…")}</p>
            </Panel>
          )}
          {decisions.status === "error" && (
            <Panel>
              <ApiFeedback error={decisions.error} retry={decisions.retry} />
            </Panel>
          )}
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <RecentActivity lang={lang} notices={notices} />
        </div>
        <div className="lg:col-span-5">
          <QuickAccess lang={lang} />
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4 text-xs text-muted-foreground">
        <span>
          {members.status === "ready" ? members.data : "—"}{" "}
          {t("membres avec mandat en cours")}
        </span>
        {members.status === "error" && (
          <ApiFeedback error={members.error} retry={members.retry} />
        )}
      </footer>
    </main>
  )
}
