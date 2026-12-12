"use client"

import { useCallback, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { Pencil, Plus, ShieldCheck, ShieldX } from "lucide-react"

import type { SeatDto } from "@/lib/api/committee"

import { createSeat, listSeats, updateSeat } from "@/lib/api/committee"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CommitteeDialog } from "./committee-dialog"
import {
  CommitteeError,
  CommitteeLoading,
  functionLabels,
} from "./committee-display"
import { useCommitteeQuery } from "./use-committee-query"
import { formatDate, todayIso } from "./utils"

export function SeatsPanel({
  canManage,
  revision,
  onMember,
  onSaved,
}: {
  canManage: boolean
  revision: number
  onMember: (id: string) => void
  onSaved: (message: string) => void
}) {
  const t = useUiText()
  const [asOf, setAsOf] = useState(todayIso)
  const [form, setForm] = useState<{ seat?: SeatDto } | null>(null)
  const load = useCallback(
    (signal: AbortSignal) => listSeats(asOf || undefined, signal),
    [asOf]
  )
  const query = useCommitteeQuery(load, revision)
  const seats = query.status === "ready" ? query.data : []
  const occupied = seats.filter(
    (seat) => seat.titular || seat.substitute
  ).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Label htmlFor="seats-as-of">{t("Occupation à la date du")}</Label>
          <Input
            id="seats-as-of"
            type="date"
            value={asOf}
            onChange={(event) => setAsOf(event.target.value)}
          />
        </div>
        {canManage && (
          <Button onClick={() => setForm({})}>
            <Plus className="me-2 size-4" />
            {t("Ajouter un siège")}
          </Button>
        )}
      </div>
      {query.status === "loading" && <CommitteeLoading />}
      {query.status === "error" && (
        <CommitteeError error={query.error} retry={query.retry} />
      )}
      {query.status === "ready" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardContent className="flex items-center gap-3 p-5">
                <ShieldCheck className="size-8 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">
                    {t("Sièges occupés")}
                  </p>
                  <p className="text-2xl font-semibold">{occupied}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-5">
                <ShieldX className="size-8 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">
                    {t("Sièges vacants")}
                  </p>
                  <p className="text-2xl font-semibold">
                    {seats.length - occupied}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
          {seats.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("Aucun siège enregistré.")}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {seats.map((seat) => (
              <Card key={seat.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">{seat.label}</h2>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          seat.titular || seat.substitute
                            ? "default"
                            : "secondary"
                        }
                      >
                        {t(
                          seat.titular || seat.substitute ? "Occupé" : "Vacant"
                        )}
                      </Badge>
                      {canManage && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("Modifier {name}", {
                            name: seat.label,
                          })}
                          onClick={() => setForm({ seat })}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <Occupant
                    label={t("Titulaire")}
                    occupant={seat.titular}
                    onMember={onMember}
                  />
                  <Occupant
                    label={t("Suppléant")}
                    occupant={seat.substitute}
                    onMember={onMember}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
      {canManage && form && (
        <SeatForm
          seat={form.seat}
          onClose={() => setForm(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}

function Occupant({
  label,
  occupant,
  onMember,
}: {
  label: string
  occupant: SeatDto["titular"]
  onMember: (id: string) => void
}) {
  const t = useUiText()
  return (
    <div className="space-y-1 rounded-lg border p-3 text-sm">
      <p className="text-muted-foreground">{label}</p>
      {occupant ? (
        <>
          <Button
            type="button"
            variant="link"
            className="h-auto whitespace-normal p-0 text-start"
            onClick={() => onMember(occupant.memberId)}
          >
            {occupant.memberName}
          </Button>
          <p>{t(functionLabels[occupant.function])}</p>
          <p className="text-xs text-muted-foreground">
            {formatDate(occupant.startDate)} — {formatDate(occupant.endDate)}
          </p>
        </>
      ) : (
        <p>{t("Aucun mandat à cette date.")}</p>
      )}
    </div>
  )
}

function SeatForm({
  seat,
  onClose,
  onSaved,
}: {
  seat?: SeatDto
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const t = useUiText()
  const [label, setLabel] = useState(seat?.label ?? "")
  return (
    <CommitteeDialog
      title={t(seat ? "Modifier le siège" : "Ajouter un siège")}
      description={t("Le libellé doit être unique dans le comité.")}
      submitLabel={t("Enregistrer")}
      onClose={onClose}
      onSubmit={async () => {
        const input = { label: label.trim() }
        if (seat) await updateSeat(seat.id, input)
        else await createSeat(input)
        onSaved(t(seat ? "Siège modifié." : "Siège créé."))
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="seat-label">{t("Libellé du siège *")}</Label>
        <Input
          id="seat-label"
          required
          pattern=".*\S.*"
          maxLength={100}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </div>
    </CommitteeDialog>
  )
}
