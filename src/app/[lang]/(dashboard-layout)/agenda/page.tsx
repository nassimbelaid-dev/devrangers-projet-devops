import { AgendaClient } from "@/features/agenda/agenda-client"
import { MeetingAgenda } from "@/features/meetings/meeting-agenda"

import type { Metadata } from "next"

import { CommitteeShell } from "@/components/committee-ui/committee-shell"

export const metadata: Metadata = {
  title: "Ordres du jour | Gestion du comité scientifique",
  description:
    "Propositions et validation des points à inscrire à l'ordre du jour",
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ meeting?: string }>
}) {
  const { meeting } = await searchParams
  const livesInPostgres =
    meeting && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(meeting)
  return (
    <CommitteeShell module="agenda" demoFeedback={!livesInPostgres}>
      {livesInPostgres ? <MeetingAgenda id={meeting} /> : <AgendaClient />}
    </CommitteeShell>
  )
}
