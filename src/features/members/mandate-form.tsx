"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"

import type {
  CreateMandateInput,
  MandateDto,
  SeatDto,
} from "@/lib/api/committee"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CommitteeDialog } from "./committee-dialog"
import { functionLabels, kindLabels } from "./committee-display"

export const emptyMandate: CreateMandateInput = {
  seatId: "",
  function: "MEMBER",
  kind: "TITULAR",
  startDate: "",
  endDate: "",
}

export function MandateFields({
  value,
  seats,
  onChange,
}: {
  value: CreateMandateInput
  seats: SeatDto[]
  onChange: (value: CreateMandateInput) => void
}) {
  const t = useUiText()
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="mandate-seat">{t("Siège au comité *")}</Label>
          <Select
            required
            value={value.seatId}
            onValueChange={(seatId) => onChange({ ...value, seatId })}
          >
            <SelectTrigger id="mandate-seat">
              <SelectValue placeholder={t("Choisir un siège")} />
            </SelectTrigger>
            <SelectContent>
              {seats.map((seat) => (
                <SelectItem key={seat.id} value={seat.id}>
                  {seat.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="mandate-kind">{t("Qualité *")}</Label>
          <Select
            value={value.kind}
            onValueChange={(kind: CreateMandateInput["kind"]) =>
              onChange({ ...value, kind })
            }
          >
            <SelectTrigger id="mandate-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(kindLabels).map(([kind, label]) => (
                <SelectItem key={kind} value={kind}>
                  {t(label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="mandate-function">{t("Fonction au comité *")}</Label>
        <Select
          value={value.function}
          onValueChange={(role: CreateMandateInput["function"]) =>
            onChange({ ...value, function: role })
          }
        >
          <SelectTrigger id="mandate-function">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(functionLabels).map(([role, label]) => (
              <SelectItem key={role} value={role}>
                {t(label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="mandate-start">{t("Début du mandat *")}</Label>
          <Input
            id="mandate-start"
            type="date"
            required
            value={value.startDate}
            onChange={(event) =>
              onChange({ ...value, startDate: event.target.value })
            }
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="mandate-end">{t("Fin du mandat *")}</Label>
          <Input
            id="mandate-end"
            type="date"
            required
            min={value.startDate || undefined}
            value={value.endDate}
            onChange={(event) =>
              onChange({ ...value, endDate: event.target.value })
            }
          />
        </div>
      </div>
    </>
  )
}

export function MandateForm({
  initial,
  seats,
  onClose,
  onSave,
}: {
  initial?: MandateDto
  seats: SeatDto[]
  onClose: () => void
  onSave: (input: CreateMandateInput) => Promise<void>
}) {
  const t = useUiText()
  const [value, setValue] = useState<CreateMandateInput>(() =>
    initial
      ? {
          seatId: initial.seatId,
          function: initial.function,
          kind: initial.kind,
          startDate: initial.startDate,
          endDate: initial.endDate,
        }
      : emptyMandate
  )

  return (
    <CommitteeDialog
      title={t(initial ? "Modifier le mandat" : "Ajouter un mandat")}
      description={t(
        "Un siège peut accueillir un titulaire et un suppléant sur la même période."
      )}
      submitLabel={t("Enregistrer")}
      onClose={onClose}
      onSubmit={() => onSave(value)}
    >
      <MandateFields value={value} seats={seats} onChange={setValue} />
    </CommitteeDialog>
  )
}
