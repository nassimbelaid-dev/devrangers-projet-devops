import type { ReactNode } from "react"

import "./committee-ui.css"

import { CommitteeFeedback } from "./committee-feedback"

type CommitteeModule =
  | "dashboard"
  | "meetings"
  | "members"
  | "actions"
  | "votes"
  | "documents"
  | "agenda"
  | "notifications"
  | "profile"

/**
 * Enveloppe visuelle partagée par les modules du comité scientifique.
 * Aucun état ni donnée métier : les stores React existants restent intacts.
 */
export function CommitteeShell({
  children,
  module,
  demoFeedback = true,
}: {
  children: ReactNode
  module: CommitteeModule
  demoFeedback?: boolean
}) {
  return (
    <div className="committee-ui" data-module={module}>
      <div className="committee-ui__content">
        {demoFeedback &&
          module !== "members" &&
          module !== "profile" &&
          module !== "meetings" && <CommitteeFeedback />}
        {children}
      </div>
    </div>
  )
}
