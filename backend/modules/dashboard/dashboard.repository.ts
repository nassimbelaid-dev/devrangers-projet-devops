import type {
  ActionStatus,
  DecisionStatus,
  Prisma,
} from "@/generated/prisma/client"
import type { DbClient } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { DashboardOverviewDto } from "./dashboard.dto"

import { buildActionVisibilityWhere } from "../actions/actions.repository"
import {
  buildVisibilityWhere,
  fromCivilDate,
  toCivilDate,
  toLocalTime,
} from "../meetings/meetings.repository"
import { readCurrentNotificationSummary } from "../notifications/notifications.service"

const UPCOMING_MEETINGS_LIMIT = 3
const UPCOMING_DEADLINES_LIMIT = 4

/**
 * Date civile courante (YYYY-MM-DD) dans le fuseau Africa/Algiers.
 */
export function getAlgiersCivilDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Algiers",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

/**
 * Agrège toutes les vues autorisées du tableau de bord à partir d'une référence temporelle unique.
 */
export async function findDashboardOverview(
  db: DbClient,
  actor: Actor,
  now: Date
): Promise<DashboardOverviewDto> {
  const todayCivil = getAlgiersCivilDate(now)
  const todayDate = fromCivilDate(todayCivil)
  const meetingVisibility = buildVisibilityWhere(actor)
  const actionVisibility = buildActionVisibilityWhere(actor)

  const upcomingMeetingsWhere: Prisma.MeetingWhereInput = {
    AND: [
      meetingVisibility,
      { status: "PLANNED" },
      { meetingDate: { gte: todayDate } },
    ],
  }

  const decisionsWhere: Prisma.DecisionWhereInput = {
    meeting: meetingVisibility,
  }

  const [
    upcomingTotal,
    upcomingRows,
    activeMandateMembers,
    actionCounts,
    deadlineRows,
    decisionCounts,
    notifications,
  ] = await Promise.all([
    // 1. Réunions planifiées à venir (total + 3 premières)
    db.meeting.count({ where: upcomingMeetingsWhere }),
    db.meeting.findMany({
      where: upcomingMeetingsWhere,
      select: {
        id: true,
        title: true,
        meetingDate: true,
        startTime: true,
        endTime: true,
        location: true,
      },
      orderBy: [{ meetingDate: "asc" }, { startTime: "asc" }, { id: "asc" }],
      take: UPCOMING_MEETINGS_LIMIT,
    }),

    // 2. Membres distincts avec un mandat actif couvrant la date du jour (bornes inclusives)
    db.mandate.findMany({
      where: {
        startDate: { lte: todayDate },
        endDate: { gte: todayDate },
      },
      select: { memberId: true },
      distinct: ["memberId"],
    }),

    // 3. Actions par statut + 4 prochaines échéances hors DONE
    db.committeeAction.groupBy({
      by: ["status"],
      where: actionVisibility,
      _count: { _all: true },
    }),
    db.committeeAction.findMany({
      where: {
        AND: [actionVisibility, { status: { not: "DONE" } }],
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        status: true,
        priority: true,
        assigneeMemberId: true,
        assignee: { select: { fullName: true } },
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      take: UPCOMING_DEADLINES_LIMIT,
    }),

    // 4. Décisions par statut (dans le périmètre Réunions)
    db.decision.groupBy({
      by: ["status"],
      where: decisionsWhere,
      _count: { _all: true },
    }),

    // 5. Même boîte et même contrôle de visibilité des cibles que la cloche.
    readCurrentNotificationSummary(db, actor),
  ])

  const actionsByStatus: Record<ActionStatus, number> = {
    TODO: 0,
    IN_PROGRESS: 0,
    DONE: 0,
  }
  let actionsTotal = 0
  for (const row of actionCounts) {
    actionsByStatus[row.status] = row._count._all
    actionsTotal += row._count._all
  }

  const decisionsByStatus: Record<DecisionStatus, number> = {
    PENDING: 0,
    ADOPTED: 0,
    REJECTED: 0,
  }
  let decisionsTotal = 0
  for (const row of decisionCounts) {
    decisionsByStatus[row.status] = row._count._all
    decisionsTotal += row._count._all
  }

  return {
    meetings: {
      upcomingTotal,
      upcoming: upcomingRows.map((m) => ({
        id: m.id,
        title: m.title,
        meetingDate: toCivilDate(m.meetingDate),
        startTime: toLocalTime(m.startTime),
        endTime: toLocalTime(m.endTime),
        location: m.location,
      })),
    },
    members: {
      activeTotal: activeMandateMembers.length,
    },
    actions: {
      total: actionsTotal,
      byStatus: actionsByStatus,
      upcomingDeadlines: deadlineRows.map((a) => {
        const dueDate = toCivilDate(a.dueDate)
        return {
          id: a.id,
          title: a.title,
          dueDate,
          status: a.status,
          priority: a.priority,
          assigneeMemberId: a.assigneeMemberId,
          assigneeName: a.assignee.fullName,
          overdue: dueDate < todayCivil,
        }
      }),
    },
    decisions: {
      total: decisionsTotal,
      byStatus: decisionsByStatus,
    },
    notifications: {
      unreadCount: notifications.unreadCount,
      recent: notifications.recent.map((n) => ({
        id: n.id,
        kind: n.kind,
        category: n.category,
        priority: n.priority,
        title: n.title,
        preview: n.preview,
        context: n.context,
        createdAt: n.createdAt,
        readAt: n.readAt,
        titleKey: n.titleKey,
        messageKey: n.messageKey,
        templateValues: n.templateValues,
      })),
    },
  }
}
