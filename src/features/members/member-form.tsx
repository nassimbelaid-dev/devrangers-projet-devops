"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"

import type {
  CreateMemberInput,
  MemberDto,
  SeatDto,
  UpdateMemberInput,
} from "@/lib/api/committee"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CommitteeDialog } from "./committee-dialog"
import { MandateFields, emptyMandate } from "./mandate-form"

type MemberFormProps = { onClose: () => void } & (
  | {
      member?: undefined
      seats: SeatDto[]
      onSave: (input: CreateMemberInput) => Promise<void>
    }
  | { member: MemberDto; onSave: (input: UpdateMemberInput) => Promise<void> }
)

export function MemberForm(props: MemberFormProps) {
  const t = useUiText()
  const { member, onClose } = props
  const [fullName, setFullName] = useState(member?.fullName ?? "")
  const [email, setEmail] = useState(member?.email ?? "")
  const [phone, setPhone] = useState(member?.phone ?? "")
  const [notes, setNotes] = useState(member?.notes ?? "")
  const [mandate, setMandate] = useState(emptyMandate)

  function save() {
    const identity = {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim() || null,
      notes: notes.trim() || null,
    }
    return props.member
      ? props.onSave(identity)
      : props.onSave({ ...identity, mandate })
  }

  return (
    <CommitteeDialog
      title={t(member ? "Modifier un membre" : "Ajouter un membre")}
      description={t(
        member
          ? "Coordonnées du membre dans l’annuaire."
          : "Coordonnées et premier mandat du membre."
      )}
      submitLabel={t(member ? "Enregistrer" : "Ajouter le membre")}
      onClose={onClose}
      onSubmit={save}
    >
      <div className="space-y-2">
        <Label htmlFor="member-name">{t("Nom complet *")}</Label>
        <Input
          id="member-name"
          required
          pattern=".*\S.*"
          maxLength={200}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="member-email">{t("Adresse e-mail *")}</Label>
          <Input
            id="member-email"
            required
            maxLength={254}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="member-phone">{t("Téléphone (facultatif)")}</Label>
          <Input
            id="member-phone"
            type="tel"
            maxLength={40}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="member-notes">{t("Observations")}</Label>
        <Textarea
          id="member-notes"
          rows={3}
          maxLength={2000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      {!props.member && (
        <div className="space-y-4 border-t pt-4">
          <h3 className="text-sm font-medium">{t("Premier mandat")}</h3>
          <MandateFields
            value={mandate}
            seats={props.seats}
            onChange={setMandate}
          />
        </div>
      )}
    </CommitteeDialog>
  )
}
