import assert from "node:assert/strict"
import test from "node:test"

import type { MinutesDetailDto } from "../src/lib/api/minutes"

import {
  archiveDecision,
  archiveDocument,
  listArchives,
} from "../src/lib/api/archives"
import {
  archiveMinutes,
  createMinutes,
  getMinutes,
  listMinutes,
  returnMinutes,
  signMinutes,
  submitMinutes,
  updateMinutes,
} from "../src/lib/api/minutes"

import { readMinutesActionIds } from "../backend/modules/actions/minutes-action-ids"
import { buildSeedData } from "../prisma/seed/data"
import { projectMinutes } from "../src/features/documents/minutes-content"
import { renderPrintableMinutes } from "../src/features/documents/utils"

test("utilise la session courante et le contrat des PV et Archives", async (t) => {
  const requests = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, _init: RequestInit) =>
      Response.json({ data: [], page: { number: 2, size: 25, total: 41 } })
  )
  const controller = new AbortController()
  const { signal } = controller
  assert.equal(
    (await listMinutes({ q: "PV 2026", page: 2 }, signal)).page.total,
    41
  )
  await getMinutes("pv/1", signal)
  await createMinutes("session/1")
  await updateMinutes("pv/1", { summary: "Résumé", nextSteps: "" })
  await submitMinutes("pv/1")
  await returnMinutes("pv/1", "Corriger")
  await signMinutes("pv/1", 4)
  await archiveMinutes("pv/1")
  await listArchives(
    { type: "MINUTES", from: "2026-01-03", to: "2026-01-03" },
    signal
  )
  await archiveDocument("doc/1")
  await archiveDecision("dec/1")
  controller.abort()

  assert.deepEqual(
    requests.mock.calls.map(({ arguments: [url, init] }) => {
      assert.ok(init)
      assert.equal(init.credentials, "same-origin")
      assert.equal(init.cache, "no-store")
      if (!init.method) assert.equal(init.signal?.aborted, true)
      return [
        url,
        init.method ?? "GET",
        typeof init.body === "string" ? JSON.parse(init.body) : null,
      ]
    }),
    [
      ["/api/v1/minutes?q=PV+2026&page=2", "GET", null],
      ["/api/v1/minutes/pv%2F1", "GET", null],
      ["/api/v1/meetings/session%2F1/minutes", "POST", {}],
      ["/api/v1/minutes/pv%2F1", "PATCH", { summary: "Résumé", nextSteps: "" }],
      ["/api/v1/minutes/pv%2F1/submit", "POST", null],
      ["/api/v1/minutes/pv%2F1/return", "POST", { correctionNote: "Corriger" }],
      ["/api/v1/minutes/pv%2F1/sign", "POST", { expectedVersion: 4 }],
      ["/api/v1/minutes/pv%2F1/archive", "POST", null],
      [
        "/api/v1/archives?type=MINUTES&from=2026-01-03&to=2026-01-03",
        "GET",
        null,
      ],
      ["/api/v1/documents/doc%2F1/archive", "POST", null],
      ["/api/v1/decisions/dec%2F1/archive", "POST", null],
    ]
  )
})

const historic = buildSeedData().minutes.find(
  (pv) => pv.officialSnapshot.actions.length
)!
const historicSnapshot = JSON.parse(JSON.stringify(historic.officialSnapshot))
const historicalDto: MinutesDetailDto = {
  id: historic.id,
  meetingId: historic.meetingId,
  meeting: {
    id: historic.meetingId,
    title: "Titre modifié après signature",
    meetingDate: "2026-04-03",
    startTime: "09:00",
    endTime: "10:00",
    location: "Salle modifiée",
    status: "MINUTES_SIGNED",
  },
  reference: historic.reference,
  status: "SIGNED",
  version: historic.version,
  summary: "<script>Résumé archivé</script>",
  nextSteps: historic.nextSteps,
  correctionNote: null,
  updatedAt: null,
  submittedAt: null,
  returnedAt: null,
  signedAt: null,
  archivedAt: null,
  secretaryName: historic.secretaryName,
  presidentName: historic.presidentName,
  signedByName: historic.signedByName ?? null,
  archivedByName: null,
  snapshotVersion: historic.snapshotVersion,
  officialSnapshot: historicSnapshot,
  draftPreview: null,
}

test("relit les PV historiques et imprime la capture sans lire les sources courantes", () => {
  const { minutes, content } = projectMinutes(historicalDto)
  assert.equal(minutes.signedAt, historicSnapshot.sourceDates.signed)
  const historicalAction = historicSnapshot.actions[0]
  assert.equal(content?.meeting.title, historicSnapshot.meeting.title)
  assert.equal(
    content?.actions.find((a) => a.id === historicalAction.id)?.status,
    undefined
  )
  assert.equal(
    content?.members.find((m) => m.id === historicalAction.assigneeMemberId)
      ?.name,
    historicalAction.assigneeName
  )
  assert.equal(
    projectMinutes({
      ...historicalDto,
      officialSnapshot: null,
      draftPreview: historicSnapshot,
    }).content,
    undefined
  )
  const html = renderPrintableMinutes(minutes, content, true)
  assert.match(html, /&lt;script&gt;Résumé archivé&lt;\/script&gt;/)
  assert.doesNotMatch(html, /Titre modifié après signature|<script>/)
})

test("projette la capture actuelle, sépare le brouillon et retrouve les actions protégées", () => {
  const current = {
    meeting: {
      ...historicSnapshot.meeting,
      meetingDate: historicSnapshot.meeting.date,
      status: "CLOSED",
    },
    participants: historicSnapshot.participants,
    agenda: historicSnapshot.agenda,
    decisions: historic.officialSnapshot.decisions.map(
      ({ result, ...decision }) => ({
        ...decision,
        ballotResult: result,
        actions: historic.officialSnapshot.actions
          .filter((a) => a.decisionId === decision.id)
          .map((a) => ({
            id: a.id,
            title: a.title,
            dueDate: a.dueDate,
            assigneeId: a.assigneeMemberId,
            assigneeName: a.assigneeName,
            status: "DONE",
          })),
      })
    ),
  }
  const snapshot = JSON.parse(JSON.stringify(current))
  const signed = projectMinutes({
    ...historicalDto,
    officialSnapshot: snapshot,
  })
  assert.equal(
    signed.content?.actions.length,
    historic.officialSnapshot.actions.length
  )
  assert.ok(signed.content?.actions.every(({ status }) => status))
  assert.equal(
    Object.keys(signed.content?.results ?? {}).length,
    current.decisions.filter((d) => d.ballotResult).length
  )
  const draftPreview = {
    ...snapshot,
    meeting: { ...snapshot.meeting, title: "Séance en cours" },
  }
  const draft = projectMinutes({
    ...historicalDto,
    status: "DRAFT",
    officialSnapshot: null,
    draftPreview,
  })
  assert.equal(draft.content?.meeting.title, "Séance en cours")
  const ids = new Set(historic.officialSnapshot.actions.map(({ id }) => id))
  assert.deepEqual(readMinutesActionIds(1, historicSnapshot), {
    ids,
    complete: true,
  })
  assert.deepEqual(readMinutesActionIds(1, snapshot), { ids, complete: true })
  assert.equal(readMinutesActionIds(1, { decisions: [{}] }).complete, false)
})
