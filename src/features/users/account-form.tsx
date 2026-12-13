"use client"

import { useCallback, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { Save } from "lucide-react"

import type {
  AccountDto,
  AccountIdentity,
  UpdateAccountInput,
} from "@/lib/api/accounts"
import type { FormEvent } from "react"

import { createAccount, getAccount, updateAccount } from "@/lib/api/accounts"
import { getRoleLabel, sessionRoles } from "@/lib/auth/permissions"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { MemberPicker } from "./member-picker"

type EditorActions = {
  currentId?: string
  onCancel: () => void
  onSaved: (account: AccountDto) => void
}

type MemberLink = AccountDto["member"]
const roles = Object.keys(sessionRoles) as AccountDto["role"][]
const identityKeys = [
  "firstName",
  "lastName",
  "email",
  "role",
  "memberId",
] as const

function accountIdentity(account?: AccountDto): AccountIdentity {
  return {
    firstName: account?.firstName ?? "",
    lastName: account?.lastName ?? "",
    email: account?.email ?? "",
    role: account?.role ?? "MEMBER",
    memberId: account?.member?.id ?? null,
  }
}

export function AccountEditor({
  id,
  ...actions
}: EditorActions & { id?: string }) {
  const t = useUiText()
  return (
    <Card className="min-w-0 rounded-2xl">
      <CardHeader>
        <CardTitle className="text-lg">
          {t(id ? "Modifier le compte" : "Ajouter un compte")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {id ? (
          <ExistingAccountForm id={id} {...actions} />
        ) : (
          <AccountForm {...actions} />
        )}
      </CardContent>
    </Card>
  )
}

function ExistingAccountForm({
  id,
  ...actions
}: EditorActions & { id: string }) {
  const t = useUiText()
  const load = useCallback(
    (signal: AbortSignal) => getAccount(id, signal),
    [id]
  )
  const result = useApiQuery(load)

  if (result.status === "loading")
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t("Chargement…")}
      </p>
    )
  if (result.status === "error") {
    return (
      <div className="space-y-3">
        <ApiFeedback error={result.error} retry={result.retry} />
        <Button type="button" variant="outline" onClick={actions.onCancel}>
          {t("Annuler")}
        </Button>
      </div>
    )
  }
  return <AccountForm account={result.data} {...actions} />
}

function AccountForm({
  account,
  currentId,
  onCancel,
  onSaved,
}: EditorActions & { account?: AccountDto }) {
  const t = useUiText()
  const [identity, setIdentity] = useState(() => accountIdentity(account))
  const [member, setMember] = useState<MemberLink>(account?.member ?? null)
  const [pending, setPending] = useState(false)
  const [validation, setValidation] = useState("")
  const [error, setError] = useState<unknown>()
  const baseline = accountIdentity(account)
  const dirty = identityKeys.some((key) => identity[key] !== baseline[key])
  const closesOwnSession =
    account &&
    account.id === currentId &&
    (identity.email.trim().toLowerCase() !== baseline.email ||
      identity.role !== baseline.role ||
      identity.memberId !== baseline.memberId)

  function update<K extends keyof AccountIdentity>(
    key: K,
    value: AccountIdentity[K]
  ) {
    setIdentity((valueBefore) => ({ ...valueBefore, [key]: value }))
    setValidation("")
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const next = {
      ...identity,
      firstName: identity.firstName.trim(),
      lastName: identity.lastName.trim(),
      email: identity.email.trim().toLowerCase(),
    }
    setError(undefined)
    if (!next.firstName || !next.lastName) {
      setValidation("Renseignez le prénom et le nom.")
      return
    }
    if (next.role !== "ADMIN" && !next.memberId) {
      setValidation("Ce rôle exige un membre associé.")
      return
    }
    const password = String(new FormData(form).get("password") ?? "")
    if (
      !account &&
      (password.trim().length < 8 ||
        new TextEncoder().encode(password).length > 1024)
    ) {
      setValidation(
        "Le mot de passe doit avoir au moins 8 caractères hors espaces périphériques et au plus 1 024 octets."
      )
      return
    }
    const fields = identityKeys.filter((key) => next[key] !== baseline[key])
    if (account && !fields.length) {
      setValidation("Aucune modification à enregistrer.")
      return
    }

    setValidation("")
    setPending(true)
    try {
      if (account) {
        const changes = Object.fromEntries(
          fields.map((key) => [key, next[key]])
        ) as UpdateAccountInput
        onSaved(await updateAccount(account.id, changes))
      } else {
        const passwordField = form.elements.namedItem("password")
        if (passwordField instanceof HTMLInputElement) passwordField.value = ""
        onSaved(await createAccount({ ...next, password }))
      }
    } catch (error) {
      setError(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={save} aria-busy={pending}>
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="user-first">{t("Prénom")}</Label>
          <Input
            id="user-first"
            required
            value={identity.firstName}
            onChange={(event) => update("firstName", event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="user-last">{t("Nom")}</Label>
          <Input
            id="user-last"
            required
            value={identity.lastName}
            onChange={(event) => update("lastName", event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="user-email">{t("Adresse e-mail")}</Label>
          <Input
            id="user-email"
            required
            type="email"
            maxLength={254}
            value={identity.email}
            onChange={(event) => update("email", event.target.value)}
          />
        </div>
        {!account && (
          <div className="space-y-2">
            <Label htmlFor="user-password">{t("Mot de passe initial")}</Label>
            <Input
              id="user-password"
              name="password"
              required
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={1024}
            />
            <p className="text-xs text-muted-foreground">
              {t("Au moins 8 caractères hors espaces périphériques.")}
            </p>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="user-role">{t("Rôle")}</Label>
          <Select
            disabled={pending}
            value={identity.role}
            onValueChange={(role: AccountDto["role"]) => update("role", role)}
          >
            <SelectTrigger id="user-role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((role) => (
                <SelectItem key={role} value={role}>
                  {t(getRoleLabel(sessionRoles[role]))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <MemberPicker
          member={member}
          optional={identity.role === "ADMIN"}
          disabled={pending}
          onChange={(next) => {
            setMember(next)
            update("memberId", next?.id ?? null)
          }}
        />
        {closesOwnSession && (
          <p className="text-sm text-muted-foreground">
            {t(
              "Cette modification révoquera vos sessions. Vous devrez vous reconnecter."
            )}
          </p>
        )}
      </fieldset>
      {validation && (
        <p role="alert" className="text-sm text-destructive">
          {t(validation)}
        </p>
      )}
      {error !== undefined && <ApiFeedback error={error} />}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={pending || Boolean(account && !dirty)}
          className="flex-1"
        >
          <Save className="size-4" />
          {t(pending ? "Opération en cours…" : "Enregistrer")}
        </Button>
        {account && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onCancel}
          >
            {t("Annuler")}
          </Button>
        )}
      </div>
    </form>
  )
}
