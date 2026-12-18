import assert from "node:assert/strict"
import test from "node:test"

import {
  castMyVote,
  closeBallot,
  getBallot,
  listBallots,
  openBallot,
  retractMyVote,
  updateBallotThresholds,
} from "../src/lib/api/ballots"
import { ApiError } from "../src/lib/api/client"
import {
  createDecision,
  getDecision,
  listDecisionNotices,
  listDecisions,
} from "../src/lib/api/decisions"

test("décisions et scrutins : contrats HTTP, pagination, filtre et sessions", async (t) => {
  const requests = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, _options: RequestInit) =>
      Response.json({ data: [], page: { number: 1, size: 25, total: 0 } })
  )
  await listDecisions({
    meetingId: "meeting",
    status: "PENDING",
    q: "titre & description",
  })
  await getDecision("decision")
  await createDecision("meeting", { title: "Objet", agendaProposalId: "point" })
  await listBallots({
    state: "CLOSED",
    outcome: "ADOPTED",
    page: 2,
    q: "DEC-2026",
  })
  await getBallot("ballot")
  await openBallot("decision", { quorumPercent: "60", majorityPercent: "50" })
  await updateBallotThresholds("ballot", { majorityPercent: "66.5" })
  await castMyVote("ballot", { choice: "FOR" })
  requests.mock.mockImplementationOnce(
    async () => new Response(null, { status: 204 })
  )
  await retractMyVote("ballot")
  await closeBallot("ballot")
  await listDecisionNotices(1)

  const actual = requests.mock.calls.map(({ arguments: [url, init] }) => {
    assert.ok(init)
    assert.equal(init.credentials, "same-origin")
    return [
      url,
      init.method ?? "GET",
      init.body ? JSON.parse(String(init.body)) : null,
    ]
  })
  assert.deepEqual(actual, [
    [
      "/api/v1/decisions?meetingId=meeting&status=PENDING&q=titre+%26+description",
      "GET",
      null,
    ],
    ["/api/v1/decisions/decision", "GET", null],
    [
      "/api/v1/meetings/meeting/decisions",
      "POST",
      { title: "Objet", agendaProposalId: "point" },
    ],
    [
      "/api/v1/ballots?state=CLOSED&outcome=ADOPTED&page=2&q=DEC-2026",
      "GET",
      null,
    ],
    ["/api/v1/ballots/ballot", "GET", null],
    [
      "/api/v1/decisions/decision/ballot",
      "POST",
      { quorumPercent: "60", majorityPercent: "50" },
    ],
    ["/api/v1/ballots/ballot/thresholds", "PATCH", { majorityPercent: "66.5" }],
    ["/api/v1/ballots/ballot/my-vote", "PUT", { choice: "FOR" }],
    ["/api/v1/ballots/ballot/my-vote", "DELETE", null],
    ["/api/v1/ballots/ballot/close", "POST", null],
    ["/api/v1/decisions/inbox?page=1", "GET", null],
  ])
})

test("une décision refusée conserve le code métier et le statut HTTP", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      {
        error: {
          code: "DECISION_AGENDA_NOT_APPROVED",
          message: "Point non validé",
        },
      },
      { status: 422 }
    )
  )
  await assert.rejects(
    createDecision("meeting", { title: "Essai", agendaProposalId: "point" }),
    (error) =>
      error instanceof ApiError &&
      error.status === 422 &&
      error.code === "DECISION_AGENDA_NOT_APPROVED"
  )
})
