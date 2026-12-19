import type {
  ActionStatus,
  DecisionStatus,
  NotificationCategory,
  NotificationKind,
  NotificationPriority,
} from "@/generated/prisma/client"

export type DashboardMeetingItemDto = {
  id: string
  title: string
  meetingDate: string // YYYY-MM-DD
  startTime: string // HH:mm
  endTime: string // HH:mm
  location: string
}

export type DashboardActionDeadlineDto = {
  id: string
  title: string
  dueDate: string // YYYY-MM-DD
  status: ActionStatus
  assigneeMemberId: string
  assigneeName: string
  overdue: boolean
}

export type DashboardNotificationItemDto = {
  id: string
  kind: NotificationKind
  category: NotificationCategory
  priority: NotificationPriority
  title: string
  preview: string
  context: string
  createdAt: string
  readAt: string | null
}

export type DashboardOverviewDto = {
  meetings: {
    upcomingTotal: number
    upcoming: DashboardMeetingItemDto[]
  }
  members: {
    activeTotal: number
  }
  actions: {
    total: number
    byStatus: Record<ActionStatus, number>
    upcomingDeadlines: DashboardActionDeadlineDto[]
  }
  decisions: {
    total: number
    byStatus: Record<DecisionStatus, number>
  }
  notifications: {
    unreadCount: number
    recent: DashboardNotificationItemDto[]
  }
}
