import type { DocumentSummary } from "@/lib/api/documents"

export const documentTypeLabels: Record<DocumentSummary["type"], string> = {
  AGENDA: "Ordre du jour",
  MINUTES: "Procès-verbal",
  REPORT: "Rapport",
  INVITATION: "Convocation",
  OTHER: "Autre",
}

export const documentStatusLabels: Record<DocumentSummary["status"], string> = {
  DRAFT: "Brouillon",
  APPROVED: "Validé",
  ARCHIVED: "Archivé",
}

export const documentVisibilityLabels: Record<
  DocumentSummary["visibility"],
  string
> = {
  COMMITTEE: "Comité",
  PRESIDENCY: "Présidence",
  ARCHIVES: "Archives",
}
