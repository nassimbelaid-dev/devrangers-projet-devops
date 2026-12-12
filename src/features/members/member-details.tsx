"use client"

import { useCallback } from "react"
import { useUiText } from "@/features/ui-text"

import type { MandateDto, MemberDto } from "@/lib/api/committee"

import { getMember } from "@/lib/api/committee"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  CommitteeError,
  CommitteeLoading,
  StatusBadge,
  functionLabels,
  kindLabels,
} from "./committee-display"
import { useCommitteeQuery } from "./use-committee-query"
import { formatDate } from "./utils"

export function MemberDetails({
  id,
  revision,
  tab,
  onClose,
  onEdit,
  onMandate,
}: {
  id: string
  revision: number
  tab: "identity" | "mandate"
  onClose: () => void
  onEdit?: (member: MemberDto) => void
  onMandate?: (mandate?: MandateDto) => void
}) {
  const t = useUiText()
  const load = useCallback((signal: AbortSignal) => getMember(id, signal), [id])
  const query = useCommitteeQuery(load, revision)
  const member = query.status === "ready" ? query.data : null
  const mandate = member?.currentMandate
  const account = member?.account

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{member?.fullName ?? t("Fiche du membre")}</DialogTitle>
          <DialogDescription>
            {t("Informations sur le membre et son mandat.")}
          </DialogDescription>
        </DialogHeader>
        {query.status === "loading" && <CommitteeLoading />}
        {query.status === "error" && (
          <CommitteeError error={query.error} retry={query.retry} />
        )}
        {member && (
          <>
            {mandate && (
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">
                  {t(functionLabels[mandate.function])}
                </Badge>
                <Badge variant="outline">{t(kindLabels[mandate.kind])}</Badge>
                <StatusBadge status={mandate.status} />
              </div>
            )}
            <Tabs defaultValue={tab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="identity">{t("Coordonnées")}</TabsTrigger>
                <TabsTrigger value="mandate">
                  {t("Historique des mandats")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="identity" className="space-y-3 pt-4 text-sm">
                <Info label={t("Nom complet")} value={member.fullName} />
                <Info label={t("Adresse e-mail")} value={member.email} />
                <Info
                  label={t("Téléphone")}
                  value={member.phone || t("Non renseigné")}
                />
                <Info
                  label={t("Observations")}
                  value={member.notes || t("Aucune")}
                />
                <Info
                  label={t("Compte utilisateur lié")}
                  value={account?.email ?? t("Aucun compte lié")}
                />
                {account && (
                  <>
                    <Info
                      label={t("Rôle d’accès")}
                      value={t(functionLabels[account.role])}
                    />
                    <Info
                      label={t("Statut du compte")}
                      value={t(account.isActive ? "Actif" : "Inactif")}
                    />
                  </>
                )}
              </TabsContent>
              <TabsContent value="mandate" className="space-y-3 pt-4 text-sm">
                {onMandate && (
                  <Button size="sm" onClick={() => onMandate()}>
                    {t("Ajouter un mandat")}
                  </Button>
                )}
                {member.mandates.length === 0 && (
                  <p className="text-muted-foreground">
                    {t("Aucun mandat enregistré.")}
                  </p>
                )}
                {member.mandates.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-lg border p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{item.seatLabel}</span>
                      <StatusBadge status={item.status} />
                    </div>
                    <p>
                      {t(functionLabels[item.function])} ·{" "}
                      {t(kindLabels[item.kind])}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDate(item.startDate)} — {formatDate(item.endDate)}
                    </p>
                    {onMandate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onMandate(item)}
                      >
                        {t("Modifier le mandat")}
                      </Button>
                    )}
                  </div>
                ))}
              </TabsContent>
            </Tabs>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("Fermer")}
          </Button>
          {member && onEdit && (
            <Button onClick={() => onEdit(member)}>
              {t("Modifier le membre")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 border-b pb-2 sm:grid-cols-[160px_1fr]">
      <span className="text-muted-foreground">{label}</span>
      <span className="break-words font-medium">{value}</span>
    </div>
  )
}
