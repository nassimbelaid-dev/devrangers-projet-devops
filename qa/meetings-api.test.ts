import assert from "node:assert/strict"
import test from "node:test"

import { ApiError } from "../src/lib/api/client"
import {
  createMeetingProposal,
  editMeetingProposal,
  getMeetingProposal,
  getOfficialMeetingAgenda,
  listAgendaNotices,
  listMeetingProposals,
  reorderMeetingAgenda,
  reviewMeetingProposal,
  withdrawMeetingProposal,
} from "../src/lib/api/meeting-agenda"
import {
  createMeeting,
  getMeeting,
  listCalendarMeetings,
  listMeetingNotices,
  listMeetings,
  replaceMeetingParticipants,
  runMeetingCommand,
  updateMeeting,
  updateMeetingAttendance,
} from "../src/lib/api/meetings"

test("réunions : enveloppe paginée et commandes authentifiées", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [], page: { number: 1, size: 25, total: 0 } })
  )
  await listMeetings({ status: "PLANNED", q: "Salle A & B", page: 1 })
  await listMeetingNotices(1)
  await getMeeting("meeting")
  const plan = {
    title: "Recette",
    meetingDate: "2027-02-10",
    startTime: "09:00",
    endTime: "10:00",
    location: "Salle A",
    description: "",
    memberIds: ["member"],
  }
  await createMeeting(plan)
  await updateMeeting("meeting", { title: "Recette modifiée" })
  await replaceMeetingParticipants("meeting", { memberIds: [] })
  await updateMeetingAttendance("meeting", {
    entries: [{ participantId: "participant", attendance: null }],
  })
  for (const action of ["invitations", "start", "close", "cancel"] as const)
    await runMeetingCommand("meeting", action)

  const sent = calls.mock.calls.map(
    (call) => call.arguments as unknown as [string, RequestInit]
  )
  assert.deepEqual(
    sent.map(([path, options]) => [path, options.method ?? "GET"]),
    [
      ["/api/v1/meetings?status=PLANNED&q=Salle+A+%26+B&page=1", "GET"],
      ["/api/v1/meetings/inbox?page=1", "GET"],
      ["/api/v1/meetings/meeting", "GET"],
      ["/api/v1/meetings", "POST"],
      ["/api/v1/meetings/meeting", "PATCH"],
      ["/api/v1/meetings/meeting/participants", "PUT"],
      ["/api/v1/meetings/meeting/attendance", "PATCH"],
      ...["invitations", "start", "close", "cancel"].map((action) => [
        `/api/v1/meetings/meeting/${action}`,
        "POST",
      ]),
    ]
  )
  assert.ok(
    sent.every(
      ([, options]) =>
        options.credentials === "same-origin" && options.cache === "no-store"
    )
  )
  assert.deepEqual(JSON.parse(String(sent[3][1].body)), plan)
  assert.deepEqual(JSON.parse(String(sent[6][1].body)), {
    entries: [{ participantId: "participant", attendance: null }],
  })
  assert.ok(sent.slice(7).every(([, options]) => options.body === undefined))

  calls.mock.mockImplementationOnce(async () =>
    Response.json(
      {
        error: {
          code: "MANDATE_NOT_APPLICABLE",
          message: "Mandat inapplicable",
          requestId: "ref-test",
        },
      },
      { status: 422 }
    )
  )
  await assert.rejects(
    createMeeting(plan),
    (error) =>
      error instanceof ApiError &&
      error.status === 422 &&
      error.code === "MANDATE_NOT_APPLICABLE" &&
      error.info.requestId === "ref-test"
  )
})

test("calendrier : toutes les pages de la période visible sont lues", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: [{ id: "deux" }],
      page: { number: 2, size: 100, total: 101 },
    })
  )
  calls.mock.mockImplementationOnce(async () =>
    Response.json({
      data: [{ id: "un" }],
      page: { number: 1, size: 100, total: 101 },
    })
  )
  const rows = await listCalendarMeetings({
    from: "2027-02-01",
    to: "2027-02-28",
  })
  assert.deepEqual(
    rows.map(({ id }) => id),
    ["un", "deux"]
  )
  assert.equal(calls.mock.callCount(), 2)
  const [url] = calls.mock.calls[1].arguments as unknown as [
    string,
    RequestInit,
  ]
  assert.match(url, /from=2027-02-01&to=2027-02-28&page=2&pageSize=100/)
})

test("agenda contextualisé : les requêtes gardent les UUID de la réunion et du point", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [], page: { number: 1, size: 25, total: 0 } })
  )
  await listMeetingProposals("meeting", {
    page: 2,
    status: "REJECTED",
    q: "Sujet & bilan",
  })
  await getOfficialMeetingAgenda("meeting")
  await getMeetingProposal("proposal")
  await listAgendaNotices(1)
  await createMeetingProposal("meeting", { title: "Sujet" })
  await editMeetingProposal("proposal", { title: "Texte corrigé" })
  await reviewMeetingProposal("proposal", {
    decision: "REJECTED",
    reviewNote: "Motif",
  })
  await reorderMeetingAgenda("meeting", ["proposal"])
  calls.mock.mockImplementationOnce(
    async () => new Response(null, { status: 204 })
  )
  await withdrawMeetingProposal("proposal")
  assert.deepEqual(
    calls.mock.calls.map((call) => (call.arguments as unknown as [string])[0]),
    [
      "/api/v1/agenda-proposals?meetingId=meeting&page=2&status=REJECTED&q=Sujet+%26+bilan",
      "/api/v1/meetings/meeting/agenda",
      "/api/v1/agenda-proposals/proposal",
      "/api/v1/agenda-proposals/inbox?page=1",
      "/api/v1/meetings/meeting/agenda-proposals",
      "/api/v1/agenda-proposals/proposal",
      "/api/v1/agenda-proposals/proposal/review",
      "/api/v1/meetings/meeting/agenda/order",
      "/api/v1/agenda-proposals/proposal",
    ]
  )
})
