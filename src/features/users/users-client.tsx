"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { toast } from "sonner"
import { Pencil, ShieldCheck, UserCheck, UserX, UsersRound } from "lucide-react"

import type { AccountDto } from "@/lib/api/accounts"

import { listAccounts, setAccountStatus } from "@/lib/api/accounts"
import { getRoleLabel, sessionRoles } from "@/lib/auth/permissions"
import { requestSessionCheck, useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ApiFeedback } from "@/components/auth/api-feedback"
import { AccountEditor } from "./account-form"

export function UsersClient() {
  const t = useUiText()
  const { user } = useAuth()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [editId, setEditId] = useState<string>()
  const [formVersion, setFormVersion] = useState(0)
  const [statusAccount, setStatusAccount] = useState<AccountDto>()
  const editor = useRef<HTMLDivElement>(null)
  const load = useCallback(
    (signal: AbortSignal) => listAccounts({ page }, signal),
    [page]
  )
  const query = useApiQuery(load, revision)
  const result = query.status === "ready" ? query.data : null
  const totalPages = result
    ? Math.max(1, Math.ceil(result.page.total / result.page.size))
    : 1

  useEffect(() => {
    if (editId) editor.current?.scrollIntoView({ block: "nearest" })
  }, [editId])

  function saved(account: AccountDto, message: string) {
    setRevision((value) => value + 1)
    toast.success(t(message))
    if (account.id === user?.id) requestSessionCheck()
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 pb-12 sm:px-0">
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium text-indigo-600">
          <UsersRound className="size-4" /> {t("Administration")}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("Comptes et rôles")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("Gérez les comptes, leurs rôles et leur accès au comité.")}
        </p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="min-w-0 rounded-2xl">
          <CardHeader>
            <CardTitle className="text-lg">
              {result
                ? t("Comptes ({count})", { count: result.page.total })
                : t("Comptes")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {query.status === "loading" && (
              <p role="status" className="text-sm text-muted-foreground">
                {t("Chargement…")}
              </p>
            )}
            {query.status === "error" && (
              <ApiFeedback error={query.error} retry={query.retry} />
            )}
            {result?.data.map((account) => (
              <div
                key={account.id}
                className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="break-words font-medium">
                    {account.firstName} {account.lastName}
                  </p>
                  <p className="break-all text-sm text-muted-foreground">
                    {account.email}
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    <ShieldCheck className="size-3" />{" "}
                    {t(getRoleLabel(sessionRoles[account.role]))}
                  </span>
                  <span
                    className={`ms-2 text-xs ${account.isActive ? "text-emerald-700" : "text-destructive"}`}
                  >
                    {t(account.isActive ? "Actif" : "Désactivé")}
                  </span>
                  {account.member && (
                    <p className="mt-1 break-words text-xs text-muted-foreground">
                      {t("Membre associé")} · {account.member.fullName}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={t("Modifier {name}", { name: account.email })}
                    onClick={() => setEditId(account.id)}
                  >
                    <Pencil className="size-3.5" />
                    {t("Modifier")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={t(
                      account.isActive
                        ? "Désactiver {email}"
                        : "Activer {email}",
                      { email: account.email }
                    )}
                    onClick={() => setStatusAccount(account)}
                  >
                    {account.isActive ? (
                      <UserX className="size-3.5" />
                    ) : (
                      <UserCheck className="size-3.5" />
                    )}
                    {t(account.isActive ? "Désactiver" : "Activer")}
                  </Button>
                </div>
              </div>
            ))}
            {result?.data.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t("Aucun compte à afficher.")}
              </p>
            )}
            {result && totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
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
          </CardContent>
        </Card>
        <div ref={editor} className="min-w-0">
          <AccountEditor
            key={editId ?? formVersion}
            id={editId}
            currentId={user?.id}
            onCancel={() => setEditId(undefined)}
            onSaved={(account) => {
              saved(account, editId ? "Compte modifié." : "Compte créé.")
              setEditId(undefined)
              setFormVersion((value) => value + 1)
            }}
          />
        </div>
      </div>
      {statusAccount && (
        <AccountStatusDialog
          account={statusAccount}
          onClose={() => setStatusAccount(undefined)}
          onSaved={(account) => {
            saved(
              account,
              account.isActive ? "Compte réactivé." : "Compte désactivé."
            )
            setStatusAccount(undefined)
          }}
        />
      )}
    </main>
  )
}

function AccountStatusDialog({
  account,
  onClose,
  onSaved,
}: {
  account: AccountDto
  onClose: () => void
  onSaved: (account: AccountDto) => void
}) {
  const t = useUiText()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()

  async function changeStatus() {
    if (pending) return
    setPending(true)
    setError(undefined)
    try {
      onSaved(await setAccountStatus(account.id, !account.isActive))
    } catch (error) {
      setError(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(
              account.isActive
                ? "Désactiver le compte ?"
                : "Réactiver le compte ?"
            )}
          </AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block break-all">{account.email}</span>
            {t(
              account.isActive
                ? "Les sessions de ce compte seront révoquées."
                : "Le compte pourra ouvrir une nouvelle session."
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error !== undefined && <ApiFeedback error={error} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {t("Annuler")}
          </AlertDialogCancel>
          <Button
            disabled={pending}
            variant={account.isActive ? "destructive" : "default"}
            onClick={changeStatus}
          >
            {t(
              pending
                ? "Opération en cours…"
                : account.isActive
                  ? "Désactiver"
                  : "Activer"
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
