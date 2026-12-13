"use client"

import { useState } from "react"
import { useUiText } from "@/features/ui-text"
import {
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Mail,
  Phone,
  RotateCcw,
  Save,
  UserRound,
} from "lucide-react"

import type { PatchProfileInput, ProfileDto } from "@/lib/api/profile"
import type { AuthUser } from "@/lib/auth/permissions"
import type { FormEvent } from "react"

import { getProfile, updateProfile } from "@/lib/api/profile"
import { getRoleLabel } from "@/lib/auth/permissions"
import { useAuth } from "@/lib/auth/session"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ApiFeedback } from "@/components/auth/api-feedback"

const emptyProfile: ProfileDto = {
  phone: null,
  position: null,
  department: null,
  bio: null,
}
const fields = ["phone", "position", "department", "bio"] as const
type ProfileField = (typeof fields)[number]
type Draft = Record<ProfileField, string>

function toDraft(profile: ProfileDto): Draft {
  return {
    phone: profile.phone ?? "",
    position: profile.position ?? "",
    department: profile.department ?? "",
    bio: profile.bio ?? "",
  }
}

export function ProfileClient() {
  const { user } = useAuth()
  return user ? <PersonalProfile key={user.id} user={user} /> : null
}

function PersonalProfile({ user }: { user: AuthUser }) {
  const t = useUiText()
  const query = useApiQuery(getProfile)
  const [persisted, setPersisted] = useState<ProfileDto>()
  const [draft, setDraft] = useState<Draft>()
  const [feedback, setFeedback] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  const saved = persisted ?? (query.status === "ready" ? query.data : undefined)
  const baseline = toDraft(saved ?? emptyProfile)
  const profile = draft ?? baseline
  const dirty = Boolean(
    saved && fields.some((key) => profile[key] !== baseline[key])
  )
  const displayName =
    `${user.firstName} ${user.lastName}`.trim() || t("Votre profil")
  const initials =
    [user.firstName, user.lastName]
      .map((name) => name.trim().charAt(0))
      .join("")
      .toLocaleUpperCase() || "CS"

  function update(key: ProfileField, value: string) {
    setDraft((current) => ({ ...(current ?? baseline), [key]: value }))
    setFeedback("")
  }

  async function persist(changes: PatchProfileInput, success: string) {
    if (!saved || pending) return
    setPending(true)
    setFeedback("")
    setError(undefined)
    try {
      const result = await updateProfile(changes)
      setPersisted(result)
      setDraft(undefined)
      setFeedback(success)
    } catch (error) {
      setError(error)
    } finally {
      setPending(false)
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const changes: PatchProfileInput = {}
    for (const key of fields) {
      if (profile[key] === baseline[key]) continue
      const value = profile[key].trim() ? profile[key] : null
      if (value !== saved?.[key]) changes[key] = value
    }
    if (Object.keys(changes).length)
      void persist(changes, "Vos informations ont été enregistrées.")
    else setDraft(undefined)
  }

  return (
    <main className="w-full space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400">
          <UserRound className="size-4" aria-hidden="true" />
          {t("Espace personnel")}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("Mon profil")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "Consultez votre identité et gérez vos informations complémentaires."
          )}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:gap-8">
        <Card className="overflow-hidden rounded-2xl border-border/60 shadow-sm">
          <div className="h-20 bg-gradient-to-r from-indigo-500/90 via-violet-500/85 to-cyan-500/80" />
          <CardContent className="relative space-y-4 px-6 pb-7 pt-0">
            <div className="-mt-9 flex size-20 items-center justify-center rounded-2xl border-4 border-background bg-indigo-50 text-2xl font-semibold text-indigo-700 shadow-sm dark:bg-indigo-950 dark:text-indigo-300">
              {initials}
            </div>
            <div className="space-y-1">
              <h2 className="break-words text-lg font-semibold">
                {displayName}
              </h2>
              <p className="break-words text-sm text-muted-foreground">
                {t(getRoleLabel(user.role))}
              </p>
            </div>
            {user.member && (
              <p className="text-sm text-muted-foreground">
                {t("Membre associé")} · {user.member.fullName}
              </p>
            )}
            <div className="space-y-4 border-t border-border/60 pt-5 text-sm">
              <div className="flex min-w-0 items-start gap-3">
                <Mail
                  className="mt-0.5 size-4 shrink-0 text-indigo-500"
                  aria-hidden="true"
                />
                <span className="break-all text-muted-foreground">
                  {user.email || t("E-mail non renseigné")}
                </span>
              </div>
              <div className="flex min-w-0 items-start gap-3">
                <Phone
                  className="mt-0.5 size-4 shrink-0 text-teal-500"
                  aria-hidden="true"
                />
                <span className="break-words text-muted-foreground">
                  {saved?.phone || t("Téléphone non renseigné")}
                </span>
              </div>
              <div className="flex min-w-0 items-start gap-3">
                <Building2
                  className="mt-0.5 size-4 shrink-0 text-violet-500"
                  aria-hidden="true"
                />
                <span className="break-words text-muted-foreground">
                  {saved?.department || t("Département non renseigné")}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardHeader className="space-y-1 px-5 pt-6 sm:px-8 sm:pt-8">
            <div className="mb-1 flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <BriefcaseBusiness className="size-4" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                {t("Informations personnelles")}
              </span>
            </div>
            <CardTitle className="text-xl">
              {t("Modifier mon profil")}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {t(
                "Vos informations complémentaires sont disponibles à chaque connexion."
              )}
            </p>
          </CardHeader>
          <CardContent className="px-5 pb-7 sm:px-8 sm:pb-8">
            {query.status === "loading" && (
              <p role="status" className="mb-4 text-sm text-muted-foreground">
                {t("Chargement…")}
              </p>
            )}
            {query.status === "error" && (
              <div className="mb-4">
                <ApiFeedback error={query.error} retry={query.retry} />
              </div>
            )}
            <form className="space-y-7" onSubmit={save} aria-busy={pending}>
              <fieldset
                disabled={!saved || pending}
                className="min-w-0 space-y-7"
              >
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-first-name">{t("Prénom")}</Label>
                    <Input
                      id="profile-first-name"
                      autoComplete="given-name"
                      value={user.firstName}
                      readOnly
                      placeholder={t("Votre prénom")}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-last-name">{t("Nom")}</Label>
                    <Input
                      id="profile-last-name"
                      autoComplete="family-name"
                      value={user.lastName}
                      readOnly
                      placeholder={t("Votre nom")}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-email">{t("Adresse e-mail")}</Label>
                    <Input
                      id="profile-email"
                      type="email"
                      autoComplete="email"
                      value={user.email}
                      readOnly
                      placeholder="prenom.nom@exemple.dz"
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-phone">{t("Téléphone")}</Label>
                    <Input
                      id="profile-phone"
                      type="tel"
                      autoComplete="tel"
                      maxLength={30}
                      value={profile.phone}
                      onChange={(e) => update("phone", e.target.value)}
                      placeholder={t("Numéro de téléphone")}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-position">
                      {t("Fonction ou poste")}
                    </Label>
                    <Input
                      id="profile-position"
                      maxLength={100}
                      value={profile.position}
                      onChange={(e) => update("position", e.target.value)}
                      placeholder={t("Enseignant-chercheur")}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="profile-department">
                      {t("Département")}
                    </Label>
                    <Input
                      id="profile-department"
                      maxLength={150}
                      value={profile.department}
                      onChange={(e) => update("department", e.target.value)}
                      placeholder={t("Nom du département")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-bio">{t("Présentation")}</Label>
                  <Textarea
                    id="profile-bio"
                    rows={4}
                    maxLength={500}
                    value={profile.bio}
                    onChange={(e) => update("bio", e.target.value)}
                    placeholder={t("Quelques informations complémentaires…")}
                    className="resize-y"
                  />
                </div>
              </fieldset>
              {error !== undefined && <ApiFeedback error={error} />}

              <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p
                  role="status"
                  aria-live="polite"
                  className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"
                >
                  {feedback ? (
                    <>
                      <CheckCircle2
                        className="size-4 shrink-0 text-teal-500"
                        aria-hidden="true"
                      />
                      {t(feedback)}
                    </>
                  ) : dirty ? (
                    t("Modifications non enregistrées")
                  ) : saved ? (
                    t("Informations à jour")
                  ) : (
                    ""
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!saved || pending}
                    onClick={() =>
                      void persist(
                        emptyProfile,
                        "Le profil a été réinitialisé."
                      )
                    }
                    className="gap-2"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {t("Réinitialiser")}
                  </Button>
                  <Button
                    type="submit"
                    disabled={!dirty || pending}
                    className="gap-2 bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    <Save className="size-4" aria-hidden="true" />
                    {t(pending ? "Opération en cours…" : "Enregistrer")}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
