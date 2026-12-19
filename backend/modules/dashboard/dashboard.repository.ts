import type {
  ActionStatus,
  DecisionStatus,
  Prisma,
} from "@/generated/prisma/client"
import type { DbClient } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { DashboardOverviewDto } from "./dashboard.dto"

import {
  buildVisibilityWhere,
  fromCivilDate,
  toCivilDate,
  toLocalTime,
} from "../meetings/meetings.repository"

const UPCOMING_MEETINGS_LIMIT = 3
const UPCOMING_DEADLINES_LIMIT = 4
const RECENT_NOTIFICATIONS_LIMIT = 5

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
 * Périmètre des actions :
 * - PRESIDENT et SECRETARY voient l'ensemble des actions du comité.
 * - MEMBER (et tout compte rattaché à un membre sans rôle de pilotage) voit uniquement ses actions assignées.
 * - ADMIN sans membre rattaché n'a aucun périmètre métier par défaut.
 */
function buildActionsVisibilityWhere(
  actor: Actor
): Prisma.CommitteeActionWhereInput {
  if (actor.role === "PRESIDENT" || actor.role === "SECRETARY") {
    return {}
  }

  if (actor.member?.id) {
    return { assigneeMemberId: actor.member.id }
  }

  return { id: { in: [] } }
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
  const actionVisibility = buildActionsVisibilityWhere(actor)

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

  const activeNotificationsWhere: Prisma.NotificationWhereInput = {
    recipientAccountId: actor.accountId,
    archivedAt: null,
    deletedAt: null,
  }

  const [
    upcomingTotal,
    upcomingRows,
    activeMandateMembers,
    actionCounts,
    deadlineRows,
    decisionCounts,
    unreadCount,
    recentNotifications,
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

    // 5. Notifications non lues + extrait récent (boîte personnelle)
    db.notification.count({
      where: {
        ...activeNotificationsWhere,
        readAt: null,
      },
    }),
    db.notification.findMany({
      where: activeNotificationsWhere,
      select: {
        id: true,
        kind: true,
        category: true,
        priority: true,
        title: true,
        preview: true,
        context: true,
        createdAt: true,
        readAt: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: RECENT_NOTIFICATIONS_LIMIT,
    }),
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
      unreadCount,
      recent: recentNotifications.map((n) => ({
        id: n.id,
        kind: n.kind,
        category: n.category,
        priority: n.priority,
        title: n.title,
        preview: n.preview,
        context: n.context,
        createdAt: n.createdAt.toISOString(),
        readAt: n.readAt ? n.readAt.toISOString() : null,
      })),
    },
  }
}
