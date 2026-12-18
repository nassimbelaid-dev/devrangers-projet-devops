import { redirect } from "next/navigation"
import { DecisionsActionsClient } from "@/features/decisions/decisions-actions-client"
import { initialDecisions } from "@/features/decisions/mock-data"

import type { Metadata } from "next"

import { seedEntityId } from "@/lib/seed-identity"

import { CommitteeShell } from "@/components/committee-ui/committee-shell"

export const metadata: Metadata = {
  title: "Décisions et actions | Gestion du comité scientifique",
  description: "Suivi des décisions et des actions du comité scientifique",
}

export default async function ActionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ decision?: string }>
}) {
  const [{ lang }, { decision }] = await Promise.all([params, searchParams])
  if (decision && initialDecisions.some(({ id }) => id === decision)) {
    redirect(`/${lang}/actions?decision=${seedEntityId("decision", decision)}`)
  }
  return (
    <CommitteeShell module="actions">
      <DecisionsActionsClient />
    </CommitteeShell>
  )
}
