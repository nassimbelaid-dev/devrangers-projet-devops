import { readDb, runInCommitteeTransaction } from "../../db/transaction"
import { emit } from "./notifications.emission"
import {
  findMeetingReminders,
  findOverdueActionNotices,
} from "./notifications.reminders.repository"

export async function runNotificationReminders(now = new Date()) {
  const [meetings, actions] = await Promise.all([
    findMeetingReminders(readDb, now),
    findOverdueActionNotices(readDb, now),
  ])

  let meetingRemindersCreated = 0
  for (const id of new Set(meetings.map((meeting) => meeting.id))) {
    meetingRemindersCreated += await runInCommitteeTransaction(async (tx) => {
      const current = await findMeetingReminders(tx, now, id)
      return emit(
        tx,
        current.map((row) => {
          const message = `Réunion prévue le ${row.schedule} (heure d’Alger).`
          return {
            recipientAccountId: row.recipientAccountId,
            kind: "RAPPEL_REUNION",
            category: "MEETINGS",
            title: `Rappel de réunion : ${row.title}`,
            preview: message,
            detail: message,
            context: row.schedule,
            createdAt: now,
            targetType: "MEETING",
            targetId: row.id,
            dedupeKey: row.dedupeKey,
          }
        })
      )
    })
  }

  let actionNoticesCreated = 0
  for (const { id } of actions) {
    actionNoticesCreated += await runInCommitteeTransaction(async (tx) => {
      const current = await findOverdueActionNotices(tx, now, id)
      return emit(
        tx,
        current.map((row) => {
          const message = `Échéance dépassée le ${row.schedule}.`
          return {
            recipientAccountId: row.recipientAccountId,
            kind: "ACTION_EN_RETARD",
            category: "ACTIONS",
            priority: "IMPORTANTE",
            title: `Action en retard : ${row.title}`,
            preview: message,
            detail: message,
            context: row.schedule,
            createdAt: now,
            targetType: "ACTION",
            targetId: row.id,
            dedupeKey: row.dedupeKey,
          }
        })
      )
    })
  }

  return { meetingRemindersCreated, actionNoticesCreated }
}
