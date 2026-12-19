import type {
  ActionPriority,
  ActionStatus,
  DecisionStatus,
} from "@/generated/prisma/client"
import type { NotificationDetailDto } from "../notifications/notifications.dto"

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
  priority: ActionPriority
  assigneeMemberId: string
  assigneeName: string
  overdue: boolean
}

export type DashboardNotificationItemDto = Pick<
  NotificationDetailDto,
  | "id"
  | "kind"
  | "category"
  | "priority"
  | "title"
  | "preview"
  | "context"
  | "createdAt"
  | "readAt"
  | "titleKey"
  | "messageKey"
  | "templateValues"
>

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
