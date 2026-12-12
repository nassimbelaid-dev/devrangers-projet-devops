import type { Prisma } from "@/generated/prisma/client"
import type { Tx } from "@backend/db/transaction"

type AuditEventInput = Pick<
  Prisma.AuditEventUncheckedCreateInput,
  "actorAccountId" | "operation" | "entityType" | "entityId" | "details"
>

/** L'appelant projette le contexte autorisé et fournit la transaction de la mutation. */
export async function record(tx: Tx, event: AuditEventInput): Promise<void> {
  await tx.auditEvent.create({ data: event, select: { id: true } })
}
