import type {
  NotificationDto,
  NotificationTarget,
} from "@/lib/api/notifications"

import { hasUiText } from "../ui-text"

export const kindLabels: Record<NotificationDto["kind"], string> = {
  CONVOCATION: "Convocation",
  REUNION_MODIFIEE: "Réunion modifiée",
  REUNION_ANNULEE: "Réunion annulée",
  RAPPEL_REUNION: "Rappel de réunion",
  PROPOSITION_AGENDA: "Proposition d'ordre du jour",
  REVUE_AGENDA: "Décision sur une proposition",
  ECHEANCE_ACTION: "Échéance d'action",
  ACTION_ATTRIBUEE: "Nouvelle action attribuée",
  ACTION_REATTRIBUEE: "Action réattribuée",
  ACTION_ECHEANCE_MODIFIEE: "Échéance d'action modifiée",
  RAPPEL_ACTION: "Rappel d'action",
  ACTION_EN_RETARD: "Action en retard",
  AVIS_DECISION: "Avis de décision",
  PV_SIGNATURE: "Procès-verbal à signer",
  PV_CORRECTION: "Correction du procès-verbal",
  PV_SIGNE: "Procès-verbal signé",
  PV_ARCHIVES: "Procès-verbal à archiver",
}

export const categoryLabels: Record<NotificationDto["category"], string> = {
  MEETINGS: "Réunions",
  AGENDA: "Ordre du jour",
  DECISIONS: "Décisions",
  ACTIONS: "Actions",
  MINUTES: "Procès-verbaux",
}

export function formatNotificationDate(value: string, locale = "fr"): string {
  const intlLocale =
    locale === "ar" ? "ar" : locale === "en" ? "en-GB" : "fr-FR"
  return new Intl.DateTimeFormat(intlLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Algiers",
  }).format(new Date(value))
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string

type NotificationText = Pick<
  NotificationDto,
  "title" | "preview" | "titleKey" | "messageKey" | "templateValues"
>

function notificationText(
  item: NotificationText,
  key: string | null,
  fallback: string,
  t: Translate
) {
  if (!key || !hasUiText(key))
    return hasUiText(fallback) ? t(fallback) : fallback
  const values = item.templateValues
  const entries =
    values && typeof values === "object" && !Array.isArray(values)
      ? Object.entries(values)
      : []
  return t(
    key,
    Object.fromEntries(
      entries.filter(
        (entry): entry is [string, string | number] =>
          typeof entry[1] === "string" || typeof entry[1] === "number"
      )
    )
  )
}

export function notificationTitle(item: NotificationText, t: Translate) {
  return notificationText(item, item.titleKey, item.title, t)
}

export function notificationMessage(
  item: NotificationText & { detail?: string },
  t: Translate
) {
  return notificationText(item, item.messageKey, item.detail ?? item.preview, t)
}

const targetPaths = {
  MEETING: "/meetings?meeting",
  AGENDA: "/agenda?proposal",
  DECISION: "/actions?decision",
  BALLOT: "/votes?ballot",
  ACTION: "/actions?action",
  MINUTES: "/documents?minutes",
} satisfies Record<NotificationTarget["type"], string | null>

export function notificationHref(
  target: NotificationTarget | null,
  locale: string
) {
  const path = target && targetPaths[target.type]
  return path && target
    ? `/${locale}${path}=${encodeURIComponent(target.id)}`
    : null
}
