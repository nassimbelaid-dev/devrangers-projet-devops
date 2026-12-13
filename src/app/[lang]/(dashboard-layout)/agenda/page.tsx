import { redirect } from "next/navigation"
import { AgendaClient } from "@/features/agenda/agenda-client"
import { initialAgendaProposals } from "@/features/agenda/mock-data"
import { initialMeetings } from "@/features/meetings/mock-data"

import type { Metadata } from "next"

import { seedEntityId } from "@/lib/seed-identity"

import { CommitteeShell } from "@/components/committee-ui/committee-shell"

export const metadata: Metadata = {
  title: "Ordres du jour | Gestion du comité scientifique",
  description:
    "Propositions et validation des points à inscrire à l'ordre du jour",
}

export default async function AgendaPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ meeting?: string; proposal?: string }>
}) {
  const [{ lang }, query] = await Promise.all([params, searchParams])
  const legacyMeeting = initialMeetings.find(({ id }) => id === query.meeting)
  const legacyProposal = initialAgendaProposals.find(
    ({ id }) => id === query.proposal
  )
  if (legacyMeeting || legacyProposal) {
    const canonical = new URLSearchParams()
    if (query.meeting)
      canonical.set(
        "meeting",
        legacyMeeting
          ? seedEntityId("meeting", legacyMeeting.id)
          : query.meeting
      )
    if (query.proposal)
      canonical.set(
        "proposal",
        legacyProposal
          ? seedEntityId("proposal", legacyProposal.id)
          : query.proposal
      )
    redirect(`/${lang}/agenda?${canonical}`)
  }

  return (
    <CommitteeShell module="agenda" demoFeedback={false}>
      <AgendaClient />
    </CommitteeShell>
  )
}
