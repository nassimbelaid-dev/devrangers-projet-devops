import { redirect } from "next/navigation"
import { initialBallots } from "@/features/votes/mock-data"
import { VotesClient } from "@/features/votes/votes-client"

import type { Metadata } from "next"

import { seedEntityId } from "@/lib/seed-identity"

import { CommitteeShell } from "@/components/committee-ui/committee-shell"

export const metadata: Metadata = {
  title: "Votes et résultats | Gestion du comité scientifique",
  description: "Scrutins, quorum et représentation du comité scientifique",
}

export default async function VotesPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ ballot?: string }>
}) {
  const [{ lang }, { ballot }] = await Promise.all([params, searchParams])
  if (ballot && initialBallots.some(({ id }) => id === ballot)) {
    redirect(`/${lang}/votes?ballot=${seedEntityId("ballot", ballot)}`)
  }
  return (
    <CommitteeShell module="votes" demoFeedback={false}>
      <VotesClient />
    </CommitteeShell>
  )
}
