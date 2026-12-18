import { Prisma } from "@/generated/prisma/client"

import type { DbClient } from "../../db/transaction"

const HOUR = 60 * 60 * 1000

type Reminder = {
  id: string
  recipientAccountId: string
  title: string
  schedule: string
  dedupeKey: string
}

type ActionReminder = Reminder & { kind: "RAPPEL_ACTION" | "ACTION_EN_RETARD" }

export function findMeetingReminders(
  db: DbClient,
  now: Date,
  meetingId?: string
) {
  const until = new Date(now.getTime() + 24 * HOUR)
  return db.$queryRaw<Reminder[]>`
    WITH candidates AS (
      SELECT m.id, a.id AS "recipientAccountId", m.title,
             (m.meeting_date + m.start_time) AT TIME ZONE 'Africa/Algiers' AS starts_at,
             to_char(m.meeting_date, 'YYYY-MM-DD') || ' ' ||
               to_char(m.meeting_date + m.start_time, 'HH24:MI') AS schedule,
             'reminder:meeting:' || m.id || ':' ||
               to_char(m.meeting_date + m.start_time, 'YYYY-MM-DD"T"HH24:MI:SS') AS "dedupeKey"
      FROM meetings m
      JOIN meeting_participants p ON p.meeting_id = m.id
      JOIN accounts a ON a.member_id = p.member_id AND a.is_active
      WHERE m.status = 'PLANNED'
        AND m.meeting_date BETWEEN (${now}::timestamptz AT TIME ZONE 'Africa/Algiers')::date
                               AND (${until}::timestamptz AT TIME ZONE 'Africa/Algiers')::date
        ${meetingId ? Prisma.sql`AND m.id = ${meetingId}::uuid` : Prisma.empty}
    )
    SELECT id, "recipientAccountId", title, schedule, "dedupeKey"
    FROM candidates c
    WHERE c.starts_at > ${now}::timestamptz AND c.starts_at <= ${until}::timestamptz
      AND NOT EXISTS (
        SELECT 1 FROM notifications n
        WHERE n.recipient_account_id = c."recipientAccountId" AND n.dedupe_key = c."dedupeKey"
      )
    ORDER BY id, "recipientAccountId"
  `
}

export function findActionReminders(
  db: DbClient,
  now: Date,
  actionId?: string
) {
  const until = new Date(now.getTime() + 48 * HOUR)
  return db.$queryRaw<ActionReminder[]>`
    WITH deadlines AS (
      SELECT t.id, a.id AS "recipientAccountId", t.title,
             to_char(t.due_date, 'YYYY-MM-DD') AS schedule,
             (t.due_date + 1)::timestamp AT TIME ZONE 'Africa/Algiers' AS deadline
      FROM actions t
      JOIN accounts a ON a.member_id = t.assignee_member_id AND a.is_active
      WHERE t.status <> 'DONE'
        AND t.due_date < (${until}::timestamptz AT TIME ZONE 'Africa/Algiers')::date
        ${actionId ? Prisma.sql`AND t.id = ${actionId}::uuid` : Prisma.empty}
    ), candidates AS (
      SELECT *, CASE WHEN deadline <= ${now}::timestamptz
        THEN 'ACTION_EN_RETARD' ELSE 'RAPPEL_ACTION' END AS kind
      FROM deadlines
      WHERE deadline <= ${until}::timestamptz
    ), occurrences AS (
      SELECT *, 'reminder:action:' || id || ':' || schedule || ':' || kind AS "dedupeKey"
      FROM candidates
    )
    SELECT id, "recipientAccountId", title, schedule, kind, "dedupeKey"
    FROM occurrences o
    WHERE NOT EXISTS (
      SELECT 1 FROM notifications n
      WHERE n.recipient_account_id = o."recipientAccountId" AND n.dedupe_key = o."dedupeKey"
    )
    ORDER BY id
  `
}
