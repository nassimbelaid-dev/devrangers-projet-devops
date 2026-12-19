"use client"

import { useUiText } from "@/features/ui-text"

import type { DecisionDto } from "@/lib/api/decisions"

import { Badge } from "@/components/ui/badge"

export const decisionLabels = {
  PENDING: "En attente",
  ADOPTED: "Adoptée",
  REJECTED: "Rejetée",
} as const satisfies Record<DecisionDto["status"], string>

export function DecisionBadge({ decision }: { decision: DecisionDto }) {
  const t = useUiText()
  return (
    <div className="flex flex-wrap gap-1">
      <Badge
        variant={
          decision.status === "REJECTED"
            ? "destructive"
            : decision.status === "ADOPTED"
              ? "secondary"
              : "outline"
        }
      >
        {t(decisionLabels[decision.status])}
      </Badge>
      {decision.blockedReason && (
        <Badge variant="outline">{t("Quorum non atteint")}</Badge>
      )}
      {decision.archivedAt && <Badge variant="outline">{t("Archivée")}</Badge>}
    </div>
  )
}
