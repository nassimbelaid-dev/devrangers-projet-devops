import type { DocumentDto } from "@/lib/api/documents"

export const documentTypes = {
  AGENDA: "Ordre du jour",
  MINUTES: "Procès-verbal",
  REPORT: "Rapport",
  INVITATION: "Convocation",
  OTHER: "Autre",
} satisfies Record<DocumentDto["type"], string>

export const documentStatuses = {
  DRAFT: "Brouillon",
  APPROVED: "Validé",
  ARCHIVED: "Archivé",
} satisfies Record<DocumentDto["status"], string>

export const documentVisibilities = {
  COMMITTEE: "Comité",
  PRESIDENCY: "Présidence",
  ARCHIVES: "Archives",
} satisfies Record<DocumentDto["visibility"], string>

export const documentTypeOptions = Object.keys(
  documentTypes
) as DocumentDto["type"][]
export const documentVisibilityOptions = Object.keys(
  documentVisibilities
) as DocumentDto["visibility"][]
