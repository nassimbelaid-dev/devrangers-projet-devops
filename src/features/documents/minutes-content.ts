import { actionStatusLabels } from "@/features/decisions/action-labels"
import { decisionLabels } from "@/features/decisions/decision-badge"
import { statusLabels } from "@/features/meetings/meeting-display"
import {
  functionLabels,
  kindLabels,
} from "@/features/members/committee-display"
import { z } from "zod"

import type { MinutesDetailDto, MinutesSummaryDto } from "@/lib/api/minutes"
import type { MeetingMinutes, MinutesSnapshot } from "./types"

export const minutesStatuses = {
  DRAFT: "Brouillon",
  TO_SIGN: "À signer",
  SIGNED: "Signé",
  ARCHIVED: "Archivé",
} satisfies Record<MinutesSummaryDto["status"], MeetingMinutes["status"]>

export type MinutesContent = {
  meeting: Omit<
    Pick<
      MinutesSnapshot["meeting"],
      | "title"
      | "date"
      | "startTime"
      | "endTime"
      | "location"
      | "status"
      | "participantIds"
      | "attendance"
      | "agenda"
      | "startedAt"
      | "closedAt"
    >,
    "status" | "agenda"
  > & {
    status?: string
    agenda: Pick<
      MinutesSnapshot["meeting"]["agenda"][number],
      "id" | "title" | "status"
    >[]
  }
  members: { id: string; name: string; role?: string; kind?: string }[]
  decisions: Pick<
    MinutesSnapshot["decisions"][number],
    "id" | "reference" | "title" | "description" | "status"
  >[]
  actions: (Pick<
    MinutesSnapshot["actions"][number],
    "id" | "title" | "decisionId" | "assigneeId" | "dueDate"
  > & {
    status?: string
  })[]
  results: Record<
    string,
    Pick<
      MinutesSnapshot["results"][string],
      | "outcome"
      | "pour"
      | "contre"
      | "abstention"
      | "representedSeatCount"
      | "activeSeatCount"
    >
  >
}

const result = z.object({
  outcome: z.enum(["ADOPTED", "REJECTED", "QUORUM_NOT_REACHED"]),
  forCount: z.number(),
  againstCount: z.number(),
  abstainCount: z.number(),
  representedSeatCount: z.number(),
  activeSeatCount: z.number(),
})

const action = z.object({
  id: z.string(),
  title: z.string(),
  decisionId: z.string().optional(),
  assigneeId: z.string().optional(),
  assigneeMemberId: z.string().optional(),
  assigneeName: z.string().optional(),
  dueDate: z.string(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
})

const snapshot = z.object({
  sourceDates: z
    .object({ signed: z.string().nullish(), updated: z.string().nullish() })
    .optional(),
  meeting: z.object({
    title: z.string(),
    date: z.string().optional(),
    meetingDate: z.string().optional(),
    startTime: z.string(),
    endTime: z.string(),
    location: z.string(),
    status: z
      .enum(["PLANNED", "IN_PROGRESS", "CLOSED", "MINUTES_SIGNED", "CANCELLED"])
      .optional(),
    startedAt: z.string().nullish(),
    closedAt: z.string().nullish(),
  }),
  participants: z.array(
    z.object({
      memberId: z.string(),
      fullName: z.string().optional(),
      name: z.string().optional(),
      attendance: z.boolean().nullish(),
      mandateKind: z.enum(["TITULAR", "SUBSTITUTE"]).optional(),
      mandateFunction: z
        .enum(["PRESIDENT", "SECRETARY", "MEMBER", "ARCHIVIST", "ADMIN"])
        .optional(),
    })
  ),
  agenda: z.array(z.object({ id: z.string(), title: z.string() })),
  decisions: z.array(
    z.object({
      id: z.string(),
      reference: z.string(),
      title: z.string(),
      description: z.string(),
      status: z.enum(["PENDING", "ADOPTED", "REJECTED"]),
      result: result.nullish(),
      ballotResult: result.nullish(),
      actions: z.array(action).optional(),
    })
  ),
  actions: z.array(action).optional(),
})

const outcomes = {
  ADOPTED: "Adoptée",
  REJECTED: "Rejetée",
  QUORUM_NOT_REACHED: "Quorum non atteint",
} as const

export function projectMinutes(dto: MinutesDetailDto): {
  minutes: MeetingMinutes
  content?: MinutesContent
} {
  const draft = dto.status === "DRAFT"
  const parsed =
    draft || dto.snapshotVersion === 1
      ? snapshot.safeParse(draft ? dto.draftPreview : dto.officialSnapshot)
      : null
  const data = parsed?.success ? parsed.data : undefined
  const minutes: MeetingMinutes = {
    id: dto.id,
    meetingId: dto.meetingId,
    reference: dto.reference,
    status: minutesStatuses[dto.status],
    version: dto.version,
    summary: dto.summary,
    nextSteps: dto.nextSteps,
    secretary: dto.secretaryName ?? "",
    president: dto.presidentName ?? "",
    signedBy: dto.signedByName ?? undefined,
    signedAt: dto.signedAt ?? data?.sourceDates?.signed ?? undefined,
    submittedAt: dto.submittedAt ?? undefined,
    archivedAt: dto.archivedAt ?? undefined,
    archivedBy: dto.archivedByName ?? undefined,
    updatedAt: dto.updatedAt ?? data?.sourceDates?.updated ?? "",
    presentMemberIds:
      data?.participants
        .filter((p) => p.attendance === true)
        .map((p) => p.memberId) ?? [],
  }
  if (!data) return { minutes }

  const members = new Map<string, MinutesContent["members"][number]>(
    data.participants.map((p) => [
      p.memberId,
      {
        id: p.memberId,
        name: p.fullName ?? p.name ?? "",
        role: p.mandateFunction && functionLabels[p.mandateFunction],
        kind: p.mandateKind && kindLabels[p.mandateKind],
      },
    ])
  )
  const linked =
    data.actions ??
    data.decisions.flatMap(({ id, actions }) =>
      (actions ?? []).map((item) => ({ ...item, decisionId: id }))
    )
  const actions = linked.map((item) => {
    const assigneeId = item.assigneeId ?? item.assigneeMemberId ?? ""
    if (assigneeId && item.assigneeName) {
      members.set(assigneeId, {
        ...members.get(assigneeId),
        id: assigneeId,
        name: item.assigneeName,
      })
    }
    return {
      id: item.id,
      title: item.title,
      decisionId: item.decisionId ?? "",
      assigneeId,
      dueDate: item.dueDate,
      status: item.status && actionStatusLabels[item.status],
    }
  })
  return {
    minutes,
    content: {
      meeting: {
        ...data.meeting,
        date: data.meeting.meetingDate ?? data.meeting.date ?? "",
        startedAt: data.meeting.startedAt ?? undefined,
        closedAt: data.meeting.closedAt ?? undefined,
        status: data.meeting.status && statusLabels[data.meeting.status],
        agenda: data.agenda.map((point) => ({ ...point, status: "Validé" })),
        participantIds: data.participants.map((p) => p.memberId),
        attendance: Object.fromEntries(
          data.participants.flatMap((p) =>
            p.attendance == null ? [] : [[p.memberId, p.attendance]]
          )
        ),
      },
      members: [...members.values()],
      decisions: data.decisions.map(
        ({ id, reference, title, description, status }) => ({
          id,
          reference,
          title,
          description,
          status: decisionLabels[status],
        })
      ),
      actions,
      results: Object.fromEntries(
        data.decisions.flatMap((decision) => {
          const ballot = decision.ballotResult ?? decision.result
          return ballot
            ? [
                [
                  decision.id,
                  {
                    outcome: outcomes[ballot.outcome],
                    pour: ballot.forCount,
                    contre: ballot.againstCount,
                    abstention: ballot.abstainCount,
                    representedSeatCount: ballot.representedSeatCount,
                    activeSeatCount: ballot.activeSeatCount,
                  },
                ],
              ]
            : []
        })
      ),
    },
  }
}
