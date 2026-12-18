"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { BallotDetailDto } from "@/lib/api/ballots"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

type Thresholds = Partial<
  Pick<BallotDetailDto, "quorumPercent" | "majorityPercent">
>

export function BallotQuorum({
  ballot,
  canEdit,
  busy,
  onSave,
}: {
  ballot: BallotDetailDto
  canEdit: boolean
  busy: boolean
  onSave: (thresholds: Thresholds) => void
}) {
  const t = useUiText()
  const quorum = ballot.quorum

  return (
    <div className="rounded-2xl border bg-card px-6 py-7 sm:px-8 sm:py-8">
      <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-center">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold">
              {t("Quorum de participation")}
            </h3>
            <span
              className={`text-xs font-medium ${quorum.quorumReached ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}
            >
              {t(quorum.quorumReached ? "● Atteint" : "○ Non atteint")}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              {quorum.representedSeatCount} / {quorum.activeSeatCount}
            </span>{" "}
            {t("sièges représentés")}
            <span className="mx-2">·</span>
            {t("minimum requis :")} {quorum.quorumMinSeats}
          </p>
        </div>
        <div className="flex flex-wrap gap-4 lg:justify-end">
          <ThresholdSelect
            id="quorum-percentage"
            label="Quorum requis"
            unit="% des sièges"
            value={ballot.quorumPercent}
            width="w-40"
            disabled={!canEdit || busy}
            save={(quorumPercent) => onSave({ quorumPercent })}
          />
          <ThresholdSelect
            id="majority-percentage"
            label="Majorité requise"
            unit="% des suffrages exprimés"
            value={ballot.majorityPercent}
            width="w-44"
            disabled={!canEdit || busy}
            save={(majorityPercent) => onSave({ majorityPercent })}
          />
        </div>
      </div>
      <div
        className="mt-7 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={t("Participation au quorum")}
        aria-valuenow={quorum.participationPercent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${quorum.participationPercent}%` }}
        />
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {t("Participation : {percent} %", {
            percent: quorum.participationPercent,
          })}
        </span>
        {ballot.result && (
          <span>
            {t("{count} vote(s) enregistré(s)", {
              count: ballot.result.votesCast,
            })}
          </span>
        )}
      </div>
    </div>
  )
}

const presets = ["50", "60", "67", "75"]

function ThresholdSelect({
  id,
  label,
  unit,
  value,
  width,
  disabled,
  save,
}: {
  id: string
  label: string
  unit: string
  value: string
  width: string
  disabled: boolean
  save: (value: string) => void
}) {
  const t = useUiText()
  const current = String(Number(value))
  const options = presets.includes(current) ? presets : [...presets, current]
  const [custom, setCustom] = useState<string>()

  return (
    <div className="space-y-2 lg:text-end">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-muted-foreground"
      >
        {t(label)}
      </label>
      <Select
        value={current}
        disabled={disabled}
        onValueChange={(next) => {
          if (next === "custom") setCustom(current)
          else save(next)
        }}
      >
        <SelectTrigger id={id} className={width}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option} {t(unit)}
            </SelectItem>
          ))}
          <SelectItem value="custom">{t("Autre valeur")}</SelectItem>
        </SelectContent>
      </Select>
      {custom !== undefined && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (disabled) return
            save(custom.trim().replace(",", "."))
            setCustom(undefined)
          }}
        >
          <Input
            className="w-24"
            aria-label={t(label)}
            inputMode="decimal"
            required
            maxLength={6}
            disabled={disabled}
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
          />
          <Button type="submit" size="sm" disabled={disabled}>
            {t("Enregistrer")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setCustom(undefined)}
          >
            {t("Annuler")}
          </Button>
        </form>
      )}
    </div>
  )
}
