import type { AccountRole, Prisma } from "@/generated/prisma/client"
import type { Tx } from "../../db/transaction"
import type { NotificationTarget } from "./notifications.dto"

import { Errors } from "../../shared/errors"
import { notificationIdSchema } from "./notifications.dto"
import {
  insertNotifications,
  notificationTargetExists,
} from "./notifications.repository"

export type NotificationEmission = Omit<
  Prisma.NotificationCreateManyInput,
  "id" | "readAt" | "archivedAt" | "deletedAt" | "dedupeKey"
> & { dedupeKey: string }

/** Les producteurs appellent ce service dans la transaction de la mutation. */
export async function emit(
  tx: Tx,
  notifications: readonly NotificationEmission[]
) {
  if (!notifications.length) return 0

  const targets = new Map<string, NotificationTarget>()
  for (const { targetType, targetId, dedupeKey } of notifications) {
    if ((targetType == null) !== (targetId == null) || !dedupeKey.trim()) {
      throw Errors.validation("Occurrence ou cible de notification invalide.")
    }
    if (targetType != null && targetId != null) {
      notificationIdSchema.parse(targetId)
      const key = `${targetType}:${targetId}`
      targets.set(key, { type: targetType, id: targetId })
    }
  }

  const existingTargets = await Promise.all(
    [...targets.values()].map((target) => notificationTargetExists(tx, target))
  )
  if (existingTargets.some((exists) => !exists)) {
    throw Errors.validation("Cible de notification introuvable.")
  }

  const accounts = await tx.account.findMany({
    where: {
      id: {
        in: [
          ...new Set(
            notifications.map(({ recipientAccountId }) => recipientAccountId)
          ),
        ],
      },
      isActive: true,
    },
    select: { id: true },
  })
  const activeIds = new Set(accounts.map(({ id }) => id))
  const data = notifications.filter(({ recipientAccountId }) =>
    activeIds.has(recipientAccountId)
  )
  if (!data.length) return 0

  // L'unicité inclut les lignes retirées et résout aussi les insertions concurrentes.
  return (await insertNotifications(tx, data)).count
}

const minutesNotices = {
  submitted: [
    {
      role: "PRESIDENT",
      kind: "PV_SIGNATURE",
      title: "Procès-verbal à signer",
    },
  ],
  returned: [
    {
      role: "SECRETARY",
      kind: "PV_CORRECTION",
      title: "Procès-verbal à corriger",
    },
  ],
  signed: [
    { role: "SECRETARY", kind: "PV_SIGNE", title: "Procès-verbal signé" },
    {
      role: "ARCHIVIST",
      kind: "PV_ARCHIVES",
      title: "Procès-verbal à archiver",
    },
  ],
} as const satisfies Record<
  string,
  readonly {
    role: AccountRole
    kind: NotificationEmission["kind"]
    title: string
  }[]
>

export async function emitMinutesNotifications(
  tx: Tx,
  input: {
    event: keyof typeof minutesNotices
    minutesId: string
    occurrence: string
    senderAccountId?: string
    senderName?: string
  }
) {
  if (!input.occurrence.trim())
    throw Errors.validation("Occurrence de procès-verbal requise.")
  const notices = minutesNotices[input.event]
  const accounts = await tx.account.findMany({
    where: { role: { in: notices.map(({ role }) => role) }, isActive: true },
    select: { id: true, role: true },
  })

  return emit(
    tx,
    notices.flatMap(({ role, kind, title }) =>
      accounts
        .filter((account) => account.role === role)
        .map(({ id }) => ({
          recipientAccountId: id,
          senderAccountId: input.senderAccountId,
          senderName: input.senderName,
          kind,
          category: "MINUTES",
          title,
          preview: title,
          detail: title,
          context: "Procès-verbaux",
          targetType: "MINUTES",
          targetId: input.minutesId,
          dedupeKey: `minutes:${input.minutesId}:${kind}:${input.occurrence}`,
        }))
    )
  )
}
