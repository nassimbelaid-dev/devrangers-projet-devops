import { MeetingsClient } from "@/features/meetings/meetings-client"
import { initialMeetings } from "@/features/meetings/mock-data"

import type { Metadata } from "next"

import { seedEntityId } from "@/lib/seed-identity"

import { CommitteeShell } from "@/components/committee-ui/committee-shell"

export const metadata: Metadata = {
  title: "Réunions | Gestion du comité scientifique",
  description: "Gestion des réunions, participants et ordres du jour",
}

export default function MeetingsPage() {
  const seedIds = Object.fromEntries(
    initialMeetings.map(({ id }) => [id, seedEntityId("meeting", id)])
  )
  return (
    <CommitteeShell module="meetings">
      <MeetingsClient seedIds={seedIds} />
    </CommitteeShell>
  )
}
