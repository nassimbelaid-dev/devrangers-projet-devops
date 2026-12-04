"use client"

import { useState } from "react"
import Link from "next/link"
import { useUiText } from "@/features/ui-text"
import { toast } from "sonner"
import { UserRound } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { LocaleType } from "@/types"

import { signOut } from "@/lib/api/auth"
import { getRoleLabel } from "@/lib/auth/permissions"
import { setSessionUser, useAuth } from "@/lib/auth/session"
import { ensureLocalizedPathname } from "@/lib/i18n"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function UserDropdown({
  dictionary,
  locale,
}: {
  dictionary: DictionaryType
  locale: LocaleType
}) {
  const t = useUiText()
  const { user } = useAuth()
  const [pending, setPending] = useState(false)
  async function logout() {
    if (pending) return
    setPending(true)
    try {
      await signOut()
      setSessionUser(null)
      window.location.replace("/" + locale + "/sign-in")
    } catch {
      toast.error(t("Déconnexion indisponible. Réessayez dans un instant."))
      setPending(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="gap-2 rounded-xl"
          title={dictionary.navigation.userNav.profile}
          aria-label={dictionary.navigation.userNav.profile}
        >
          <UserRound className="size-4" aria-hidden="true" />
          <span className="hidden text-left sm:inline">
            <span className="block max-w-36 truncate text-sm font-medium">
              {user
                ? `${user.firstName} ${user.lastName}`
                : dictionary.navigation.userNav.profile}
            </span>
            <span className="block max-w-36 truncate text-xs text-muted-foreground">
              {user ? t(getRoleLabel(user.role)) : ""}
            </span>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {user && (
          <div className="px-2 py-1.5">
            <p className="text-sm font-medium">
              {user.firstName} {user.lastName}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(getRoleLabel(user.role))}
            </p>
          </div>
        )}
        <DropdownMenuItem asChild>
          <Link href={ensureLocalizedPathname("/profile", locale)}>
            {dictionary.navigation.userNav.profile}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={pending} onSelect={logout}>
          {pending
            ? t("Déconnexion en cours…")
            : dictionary.navigation.userNav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
