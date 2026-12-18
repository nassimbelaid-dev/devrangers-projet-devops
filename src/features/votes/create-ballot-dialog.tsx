"use client"

import { useRef, useState } from "react"
import { useUiText } from "@/features/ui-text"
import { Plus } from "lucide-react"

import type { DecisionDto } from "@/lib/api/decisions"

import { openBallot } from "@/lib/api/ballots"
import { listDecisions } from "@/lib/api/decisions"

import { useApiQuery } from "@/hooks/use-api-query"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ApiFeedback } from "@/components/auth/api-feedback"

async function loadAvailableDecisions(
  signal: AbortSignal
): Promise<DecisionDto[]> {
  const available: DecisionDto[] = []
  let page = 1
  while (true) {
    const result = await listDecisions(
      { status: "PENDING", page, pageSize: 100 },
      signal
    )
    available.push(
      ...result.data.filter(
        (decision) =>
          decision.meetingStatus === "IN_PROGRESS" &&
          !decision.ballotId &&
          !decision.archivedAt
      )
    )
    if (page * result.page.size >= result.page.total) return available
    page++
  }
}

export function CreateBallotDialog({
  close,
  saved,
}: {
  close: () => void
  saved: (id: string) => void
}) {
  const t = useUiText()
  const [decisionId, setDecisionId] = useState("")
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState<{ error: unknown }>()
  const pending = useRef(false)
  const query = useApiQuery(loadAvailableDecisions)
  const decisions = query.status === "ready" ? query.data : []
  const selected = decisions.some(({ id }) => id === decisionId)
    ? decisionId
    : ""

  async function submit() {
    if (!selected || pending.current) return
    pending.current = true
    setBusy(true)
    setIssue(undefined)
    try {
      const ballot = await openBallot(selected, {})
      saved(ballot.id)
    } catch (error) {
      setIssue({ error })
      query.retry()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Nouveau scrutin")}</DialogTitle>
          <DialogDescription>
            {t("Choisissez une décision en attente dans une réunion en cours.")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-3">
          <Label htmlFor="new-ballot-decision">
            {t("Décision à soumettre au vote")}
          </Label>
          {query.status === "loading" && (
            <p role="status">{t("Chargement…")}</p>
          )}
          {query.status === "error" && (
            <ApiFeedback error={query.error} retry={query.retry} />
          )}
          {query.status === "ready" &&
            (decisions.length ? (
              <Select
                value={selected}
                onValueChange={setDecisionId}
                disabled={busy}
              >
                <SelectTrigger id="new-ballot-decision">
                  <SelectValue placeholder={t("Choisir une décision")} />
                </SelectTrigger>
                <SelectContent>
                  {decisions.map((decision) => (
                    <SelectItem key={decision.id} value={decision.id}>
                      {decision.reference} — {decision.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                {t("Aucune décision disponible pour un nouveau scrutin.")}
              </p>
            ))}
          <p className="text-xs text-muted-foreground">
            {t("Un seul scrutin peut être ouvert pour chaque décision.")}
          </p>
        </div>
        {issue && <ApiFeedback error={issue.error} />}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={close}
            disabled={busy}
          >
            {t("Annuler")}
          </Button>
          <Button
            type="button"
            disabled={!selected || busy}
            onClick={() => void submit()}
          >
            <Plus className="mr-2 size-4" /> {t("Créer le scrutin")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
