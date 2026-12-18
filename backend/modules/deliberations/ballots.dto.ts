import { z } from "zod"

import type {
  BallotOutcome,
  BallotState,
  MandateFunction,
  MandateKind,
  MeetingStatus,
  VoteChoice,
} from "@/generated/prisma/client"

const uuidSchema = z.string().uuid("Identifiant UUID invalide")

export const ballotIdSchema = uuidSchema
export const decisionIdForBallotSchema = uuidSchema

/**
 * Seuil en pourcentage : chaîne décimale entre 1 et 100 inclus avec au plus deux décimales.
 * Exemple valide : "60", "50.00", "66.67", "100".
 */
export const thresholdPercentSchema = z
  .string()
  .trim()
  .regex(
    /^(?:100(?:\.0{1,2})?|[1-9]\d?(?:\.\d{1,2})?)$/,
    "Le seuil doit être compris entre 1 et 100 avec au plus deux décimales"
  )
  .transform((val) => Number(val).toFixed(2))

export const listBallotsQuerySchema = z
  .object({
    meetingId: uuidSchema.optional(),
    state: z.enum(["OPEN", "CLOSED"]).optional(),
    outcome: z.enum(["ADOPTED", "REJECTED", "QUORUM_NOT_REACHED"]).optional(),
    q: z.string().trim().min(1).max(200).optional(),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(Number.MAX_SAFE_INTEGER)
      .default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()

export const openBallotSchema = z
  .object({
    quorumPercent: thresholdPercentSchema.optional(),
    majorityPercent: thresholdPercentSchema.optional(),
  })
  .strict()

export const updateBallotThresholdsSchema = z
  .object({
    quorumPercent: thresholdPercentSchema.optional(),
    majorityPercent: thresholdPercentSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.quorumPercent !== undefined || data.majorityPercent !== undefined,
    {
      message:
        "Au moins un seuil (quorumPercent ou majorityPercent) est requis",
    }
  )

export const castVoteSchema = z
  .object({
    choice: z.enum(["FOR", "AGAINST", "ABSTAIN"]),
  })
  .strict()

export type ListBallotsQuery = z.infer<typeof listBallotsQuerySchema>
export type OpenBallotInput = z.infer<typeof openBallotSchema>
export type UpdateBallotThresholdsInput = z.infer<
  typeof updateBallotThresholdsSchema
>
export type CastVoteInput = z.infer<typeof castVoteSchema>

export type MyBallotVoteDto = {
  choice: VoteChoice
  votedAt: string | null
}

export type BallotRepresentativeDto = {
  seatId: string
  seatLabel: string
  memberId: string
  fullName: string
  mandateKind: MandateKind
  mandateFunction: MandateFunction | null
}

export type BallotSeatDto = { seatId: string; seatLabel: string }

export type BallotPresenceDto = BallotSeatDto & {
  memberId: string
  fullName: string
  mandateKind: MandateKind
  attendance: boolean | null
}

export type BallotQuorumDto = {
  activeSeatCount: number
  representedSeatCount: number
  quorumMinSeats: number
  participationPercent: number
  quorumReached: boolean
}

export type BallotResultDto = {
  capturedAt: string | null
  quorumPercent: string
  majorityPercent: string
  ruleVersion: string
  activeSeatCount: number
  representedSeatCount: number
  quorumMinSeats: number
  participationPercent: number
  forCount: number
  againstCount: number
  abstainCount: number
  votesCast: number
  uncastCount: number
  expressedCount: number
  snapshotVersion: number
  quorumReached: boolean
  outcome: BallotOutcome
}

export type BallotSummaryDto = {
  id: string
  meetingId: string
  decisionId: string
  decisionReference: string
  decisionTitle: string
  meetingDate: string
  state: BallotState
  quorumPercent: string
  majorityPercent: string
  openedAt: string | null
  closedAt: string | null
  myVote: MyBallotVoteDto | null
  outcome: BallotOutcome | null
}

export type BallotDetailDto = BallotSummaryDto & {
  decisionDescription: string
  meetingTitle: string
  meetingStatus: MeetingStatus
  canVote: boolean
  mySeatId: string | null
  quorum: BallotQuorumDto
  seats: BallotSeatDto[]
  presence: BallotPresenceDto[]
  representatives: BallotRepresentativeDto[]
  result: BallotResultDto | null
}
