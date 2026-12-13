"use client"

import { useCallback, useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { CreateMeetingInput, MeetingDetailDto } from "@/lib/api/meetings"
import type { FormEvent } from "react"

import { ApiError } from "@/lib/api/client"
import { listSeats } from "@/lib/api/committee"
import {
  createMeeting,
  replaceMeetingParticipants,
  updateMeeting,
} from "@/lib/api/meetings"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"

type Plan = Omit<CreateMeetingInput, "memberIds">
type SelectedMember = { id: string; name: string }

function planOf(meeting?: MeetingDetailDto): Plan {
  return {
    title: meeting?.title ?? "",
    meetingDate: meeting?.meetingDate ?? "",
    startTime: meeting?.startTime ?? "09:00",
    endTime: meeting?.endTime ?? "10:00",
    location: meeting?.location ?? "",
    description: meeting?.description ?? "",
  }
}

export function MeetingForm({
  initialMeeting,
  close,
  onSaved,
}: {
  initialMeeting?: MeetingDetailDto
  close: () => void
  onSaved: (meeting: MeetingDetailDto) => void
}) {
  const t = useUiText()
  const [form, setForm] = useState(() => planOf(initialMeeting))
  const [selected, setSelected] = useState<SelectedMember[]>(
    () =>
      initialMeeting?.participants.map((p) => ({
        id: p.memberId,
        name: p.fullName,
      })) ?? []
  )
  const [error, setError] = useState<unknown>()
  const [validation, setValidation] = useState("")
  const [pending, setPending] = useState(false)
  const editable = !initialMeeting || initialMeeting.status === "PLANNED"
  const mandateMessage =
    error instanceof ApiError && error.code === "MANDATE_NOT_APPLICABLE"
      ? t("Aucun mandat valide à la date de la réunion pour {names}.", {
          names: error.message
            .replace(/^Aucun mandat valide à la date de la réunion pour : /, "")
            .replace(/\.$/, ""),
        })
      : undefined

  function field(key: keyof Plan, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
    setValidation("")
  }

  function toggle(member: SelectedMember, checked: boolean) {
    setSelected((current) =>
      checked
        ? [...current.filter(({ id }) => id !== member.id), member]
        : current.filter(({ id }) => id !== member.id)
    )
    setValidation("")
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editable || pending) return
    const clean = {
      ...form,
      title: form.title.trim(),
      location: form.location.trim(),
      description: form.description.trim(),
    }
    if (
      !clean.title ||
      !clean.location ||
      !clean.meetingDate ||
      !clean.startTime ||
      !clean.endTime
    ) {
      setValidation("Renseigne le titre, la date, les horaires et la salle.")
      return
    }
    if (clean.endTime <= clean.startTime) {
      setValidation("L'heure de fin doit être postérieure à l'heure de début.")
      return
    }

    const memberIds = selected.map(({ id }) => id)
    setPending(true)
    setValidation("")
    setError(undefined)
    try {
      if (!initialMeeting) {
        onSaved(await createMeeting({ ...clean, memberIds }))
        return
      }

      const before = planOf(initialMeeting)
      const changes = Object.fromEntries(
        (Object.keys(clean) as (keyof Plan)[])
          .filter((key) => clean[key] !== before[key])
          .map((key) => [key, clean[key]])
      )
      const membersChanged =
        memberIds.length !== initialMeeting.participants.length ||
        initialMeeting.participants.some(
          ({ memberId }) => !memberIds.includes(memberId)
        )
      if (Object.keys(changes).length) {
        onSaved(
          await updateMeeting(initialMeeting.id, {
            ...changes,
            ...(membersChanged ? { memberIds } : {}),
          })
        )
      } else if (membersChanged) {
        onSaved(
          await replaceMeetingParticipants(initialMeeting.id, { memberIds })
        )
      } else {
        setValidation("Aucune modification à enregistrer.")
      }
    } catch (error) {
      setError(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {t(initialMeeting ? "Modifier la réunion" : "Créer une réunion")}
          </DialogTitle>
          <DialogDescription>
            {t("Informations et participants.")}
          </DialogDescription>
        </DialogHeader>
        {!editable && (
          <p role="alert" className="text-sm text-destructive">
            {t("Seules les réunions planifiées peuvent être modifiées.")}
          </p>
        )}
        <form onSubmit={save} className="space-y-5" aria-busy={pending}>
          <fieldset disabled={!editable || pending} className="min-w-0">
            <Tabs defaultValue="general">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="general">{t("Informations")}</TabsTrigger>
                <TabsTrigger value="participants">
                  {t("Participants")} ({selected.length})
                </TabsTrigger>
              </TabsList>
              <TabsContent value="general" className="space-y-4 pt-3">
                <div className="space-y-2">
                  <Label htmlFor="meeting-title">{t("Titre *")}</Label>
                  <Input
                    id="meeting-title"
                    maxLength={250}
                    value={form.title}
                    onChange={(event) => field("title", event.target.value)}
                    placeholder={t("Ex. Réunion ordinaire du comité")}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {(
                    [
                      ["meetingDate", "meeting-date", "Date *", "date"],
                      ["startTime", "meeting-start", "Début *", "time"],
                      ["endTime", "meeting-end", "Fin *", "time"],
                    ] as const
                  ).map(([key, id, label, type]) => (
                    <div key={id} className="min-w-0 space-y-2">
                      <Label htmlFor={id}>{t(label)}</Label>
                      <Input
                        id={id}
                        type={type}
                        value={form[key]}
                        onChange={(event) => field(key, event.target.value)}
                      />
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meeting-location">
                    {t("Salle / lieu *")}
                  </Label>
                  <Input
                    id="meeting-location"
                    maxLength={250}
                    value={form.location}
                    onChange={(event) => field("location", event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meeting-description">
                    {t("Description")}
                  </Label>
                  <Textarea
                    id="meeting-description"
                    maxLength={4000}
                    value={form.description}
                    onChange={(event) =>
                      field("description", event.target.value)
                    }
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("Statut géré par le workflow de la réunion.")}
                </p>
              </TabsContent>
              <TabsContent value="participants" className="space-y-3 pt-3">
                <ParticipantPicker
                  date={form.meetingDate}
                  selected={selected}
                  onToggle={toggle}
                />
              </TabsContent>
            </Tabs>
          </fieldset>
          {validation && (
            <p role="alert" className="text-sm text-destructive">
              {t(validation)}
            </p>
          )}
          {error !== undefined && (
            <ApiFeedback error={error} message={mandateMessage} />
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {t("Annuler")}
            </Button>
            <Button type="submit" disabled={!editable || pending}>
              {t(
                pending
                  ? "Opération en cours…"
                  : initialMeeting
                    ? "Enregistrer les modifications"
                    : "Créer la réunion"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ParticipantPicker({
  date,
  selected,
  onToggle,
}: {
  date: string
  selected: SelectedMember[]
  onToggle: (member: SelectedMember, checked: boolean) => void
}) {
  const t = useUiText()
  const [search, setSearch] = useState("")
  const load = useCallback(
    (signal: AbortSignal) =>
      date ? listSeats(date, signal) : Promise.resolve([]),
    [date]
  )
  const result = useApiQuery(load)
  const seats = result.status === "ready" ? result.data : []
  const options = seats.flatMap((seat) => [
    ...(seat.titular
      ? [
          {
            id: seat.titular.memberId,
            name: seat.titular.memberName,
            subtitle: `${t("Titulaire")} · ${seat.label}`,
          },
        ]
      : []),
    ...(seat.substitute
      ? [
          {
            id: seat.substitute.memberId,
            name: seat.substitute.memberName,
            subtitle: `${t("Suppléant")} · ${seat.label}`,
          },
        ]
      : []),
  ])
  const selectedOutsideDate = selected.filter(
    (member) => !options.some(({ id }) => id === member.id)
  )
  const found = options.filter((member) =>
    member.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  )
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {t("Sélectionne les membres invités à cette réunion.")}
      </p>
      {!date && (
        <p className="text-sm">
          {t(
            "Choisissez la date de la réunion pour afficher les membres éligibles."
          )}
        </p>
      )}
      {date && result.status === "loading" && (
        <p role="status" className="text-sm">
          {t("Chargement…")}
        </p>
      )}
      {result.status === "error" && (
        <ApiFeedback error={result.error} retry={result.retry} />
      )}
      {date && options.length > 0 && (
        <Input
          type="search"
          aria-label={t("Rechercher un membre")}
          placeholder={t("Rechercher un membre")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      {date && result.status === "ready" && !found.length && (
        <p className="text-sm text-muted-foreground">
          {t("Aucun membre ne correspond à ces critères.")}
        </p>
      )}
      <div className="max-h-64 space-y-2 overflow-y-auto">
        {selectedOutsideDate.map((member) => (
          <label
            key={member.id}
            className="flex items-center gap-2 rounded-lg border p-2 text-sm"
          >
            <Checkbox checked onCheckedChange={() => onToggle(member, false)} />
            <span>
              {member.name}
              {date && result.status === "ready"
                ? ` · ${t("Mandat hors période")}`
                : ""}
            </span>
          </label>
        ))}
        {found.map((member) => (
          <label
            key={member.id}
            className="flex items-center gap-2 rounded-lg border p-2 text-sm"
          >
            <Checkbox
              checked={selected.some(({ id }) => id === member.id)}
              onCheckedChange={(checked) => onToggle(member, checked === true)}
            />
            <span>
              {member.name}{" "}
              <span className="text-muted-foreground">· {member.subtitle}</span>
            </span>
          </label>
        ))}
      </div>
    </>
  )
}
