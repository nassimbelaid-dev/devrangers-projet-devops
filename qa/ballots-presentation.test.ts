import assert from "node:assert/strict"
import test from "node:test"

import type { DbClient } from "../backend/db/transaction"
import type { Actor } from "../backend/modules/auth/auth.dto"

import {
  findVisibleBallotDetail,
  findVisibleBallots,
} from "../backend/modules/deliberations/ballots.repository"

const actor: Actor = {
  sessionId: "session",
  accountId: "account",
  email: "member@example.test",
  firstName: "Camille",
  lastName: "Martin",
  role: "MEMBER",
  member: { id: "member", fullName: "Camille Martin" },
}

const date = new Date("2027-02-15T00:00:00Z")
const ballot = {
  id: "ballot",
  meetingId: "meeting",
  decisionId: "decision",
  state: "OPEN",
  quorumPercent: "60.00",
  majorityPercent: "50.00",
  openedAt: date,
  closedAt: null,
  decision: {
    reference: "DEC-2027-001",
    title: "Calendrier",
    description: "Calendrier des séances",
    meeting: {
      id: "meeting",
      title: "Comité",
      status: "IN_PROGRESS",
      meetingDate: date,
    },
  },
  result: null,
}

test("ouvert : le quorum expose les présences et uniquement le vote propre", async () => {
  const db = {
    ballot: { findFirst: async () => ballot },
    ballotVote: {
      findFirst: async ({ where }: { where: unknown }) => {
        assert.deepEqual(where, {
          ballotId: "ballot",
          participation: { memberId: "member" },
        })
        return { choice: "FOR", votedAt: date }
      },
    },
    mandate: {
      findMany: async () => [
        { seatId: "seat-a", seat: { label: "A" } },
        { seatId: "seat-b", seat: { label: "B" } },
      ],
    },
    meetingParticipant: {
      findMany: async () => [
        {
          id: "participation",
          memberId: "member",
          mandateId: "mandate",
          attendance: true,
          attendanceRecordedAt: date,
          member: { fullName: "Camille Martin" },
          mandate: {
            kind: "TITULAR",
            function: "MEMBER",
            seatId: "seat-a",
            seat: { label: "A" },
            startDate: date,
            endDate: date,
          },
        },
      ],
    },
  } as unknown as DbClient

  const detail = await findVisibleBallotDetail(db, actor, "ballot")
  assert.ok(detail)
  assert.deepEqual(detail.quorum, {
    activeSeatCount: 2,
    representedSeatCount: 1,
    quorumMinSeats: 2,
    participationPercent: 50,
    quorumReached: false,
  })
  assert.equal(detail.result, null)
  assert.equal(detail.canVote, true)
  assert.equal(detail.mySeatId, "seat-a")
  assert.equal(detail.myVote?.choice, "FOR")
  assert.equal(detail.seats.length, 2)
  assert.equal(detail.presence[0]?.attendance, true)
  for (const entry of [...detail.representatives, ...detail.presence]) {
    assert.equal("choice" in entry, false)
  }
})

test("clos : les données héritées sont lues dans les captures, sans consulter les présences courantes", async () => {
  const snapshotMember = { memberId: "member", name: "Camille Martin" }
  const db = {
    ballot: {
      findFirst: async () => ({
        ...ballot,
        state: "CLOSED",
        closedAt: date,
        result: {
          activeSeatCount: 1,
          representedSeatCount: 1,
          quorumMinSeats: 1,
          participationPercent: 100,
          quorumReached: true,
          outcome: "ADOPTED",
          quorumPercent: "60.00",
          majorityPercent: "50.00",
          votesCast: 1,
          forCount: 1,
          againstCount: 0,
          abstainCount: 0,
          expressedCount: 1,
          uncastCount: 0,
          snapshotVersion: 1,
          ruleVersion: "committee-v1",
          capturedAt: null,
          representationSnapshot: [
            {
              seatId: "seat-a",
              seatLabel: "A",
              titular: snapshotMember,
              representative: snapshotMember,
              representativeKind: "TITULAR",
            },
          ],
          presenceSnapshot: [
            { ...snapshotMember, attendance: true, choice: "FOR" },
          ],
        },
      }),
    },
  } as unknown as DbClient

  const detail = await findVisibleBallotDetail(
    db,
    { ...actor, member: null },
    "ballot"
  )
  assert.ok(detail)
  assert.equal(detail.quorum.quorumReached, true)
  assert.equal(detail.result?.forCount, 1)
  assert.equal(detail.canVote, false)
  assert.equal(detail.myVote, null)
  assert.deepEqual(detail.presence, [
    {
      seatId: "seat-a",
      seatLabel: "A",
      memberId: "member",
      fullName: "Camille Martin",
      mandateKind: "TITULAR",
      attendance: true,
    },
  ])
  assert.equal(detail.representatives[0]?.mandateFunction, null)
})

test("liste : le compteur adopté conserve le périmètre de visibilité et la date de réunion", async () => {
  const db = {
    ballot: {
      count: async ({ where }: { where: { AND: unknown[] } }) => {
        assert.deepEqual(where.AND, [
          {
            decision: {
              meeting: {
                OR: [{ participants: { some: { memberId: "member" } } }],
              },
            },
          },
          { result: { outcome: "ADOPTED" } },
        ])
        return 1
      },
      findMany: async () => [
        { ...ballot, state: "CLOSED", result: { outcome: "ADOPTED" } },
      ],
    },
  } as unknown as DbClient

  const listed = await findVisibleBallots(db, actor, {
    outcome: "ADOPTED",
    page: 1,
    pageSize: 1,
  })
  assert.equal(listed.total, 1)
  assert.equal(listed.rows[0]?.meetingDate, "2027-02-15")
  assert.equal(listed.rows[0]?.outcome, "ADOPTED")
})
