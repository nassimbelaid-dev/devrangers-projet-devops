"use client"

import { useCallback, useDeferredValue, useState } from "react"
import { useUiText } from "@/features/ui-text"

import type { AccountDto } from "@/lib/api/accounts"

import { listMembers } from "@/lib/api/committee"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ApiFeedback } from "@/components/auth/api-feedback"

type MemberLink = AccountDto["member"]

export function MemberPicker({
  member,
  optional,
  disabled,
  onChange,
}: {
  member: MemberLink
  optional: boolean
  disabled: boolean
  onChange: (member: MemberLink) => void
}) {
  const t = useUiText()
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const q = useDeferredValue(search.trim())
  const load = useCallback(
    (signal: AbortSignal) => listMembers({ q, page }, signal),
    [q, page]
  )
  const query = useApiQuery(load)
  const result = query.status === "ready" ? query.data : null
  const options = result?.data ?? []
  const totalPages = result
    ? Math.max(1, Math.ceil(result.page.total / result.page.size))
    : 1

  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor="user-member-search">{t("Rechercher un membre")}</Label>
      <Input
        id="user-member-search"
        type="search"
        maxLength={100}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
          setPage(1)
        }}
      />
      <Label htmlFor="user-member">
        {t(optional ? "Membre associé (facultatif)" : "Membre associé")}
      </Label>
      <Select
        disabled={disabled}
        value={member?.id ?? (optional ? "none" : "")}
        onValueChange={(id) => {
          if (id === "none") onChange(null)
          else {
            const selected = options.find((item) => item.id === id)
            if (selected)
              onChange({ id: selected.id, fullName: selected.fullName })
          }
        }}
      >
        <SelectTrigger id="user-member" className="w-full">
          <SelectValue placeholder={t("Choisir un membre")} />
        </SelectTrigger>
        <SelectContent>
          {optional && (
            <SelectItem value="none">{t("Aucun membre associé")}</SelectItem>
          )}
          {member && !options.some((item) => item.id === member.id) && (
            <SelectItem value={member.id}>{member.fullName}</SelectItem>
          )}
          {options.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.fullName} · {item.email}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.status === "loading" && (
        <p role="status" className="text-xs text-muted-foreground">
          {t("Chargement…")}
        </p>
      )}
      {query.status === "error" && (
        <ApiFeedback error={query.error} retry={query.retry} />
      )}
      {result?.data.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t("Aucun membre ne correspond à ces critères.")}
        </p>
      )}
      {result && totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("Précédent")}
          </Button>
          <span>
            {t("Page {page} sur {total}", { page, total: totalPages })}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t("Suivant")}
          </Button>
        </div>
      )}
    </div>
  )
}
