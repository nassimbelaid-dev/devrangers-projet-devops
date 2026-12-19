import type { Prisma } from "@/generated/prisma/client"
import type { DbClient } from "../../db/transaction"
import type { Actor } from "../auth/auth.dto"
import type { ArchiveEntryDto, ArchiveEntryType } from "./archives.dto"

import { buildDocumentVisibilityWhere } from "../documents/documents.access"
import { buildVisibilityWhere } from "../meetings/meetings.repository"
import {
  buildMinutesVisibilityWhere,
  readMinutesMeetingTitle,
} from "../minutes/minutes.repository"

/**
 * Normalisation casse, accents et ponctuation pour la recherche d'archives.
 */
export function normalizeArchiveText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

type RawArchiveItem = ArchiveEntryDto & {
  searchableText: string
  archivedAtMs: number
}

export async function findVisibleArchives(
  db: DbClient,
  actor: Actor,
  params: {
    type?: ArchiveEntryType
    meetingId?: string
    from?: string
    to?: string
    q?: string
    page: number
    pageSize: number
  }
): Promise<{ total: number; rows: ArchiveEntryDto[] }> {
  const meetingVisibility = buildVisibilityWhere(actor)
  const items: RawArchiveItem[] = []

  const archivedAtFilter: Prisma.DateTimeNullableFilter = {
    not: null,
    ...(params.from ? { gte: new Date(`${params.from}T00:00:00.000Z`) } : {}),
    ...(params.to ? { lte: new Date(`${params.to}T23:59:59.999Z`) } : {}),
  }

  // 1. Décisions archivées
  if (!params.type || params.type === "DECISION") {
    const decisions = await db.decision.findMany({
      where: {
        archivedAt: archivedAtFilter,
        ...(params.meetingId ? { meetingId: params.meetingId } : {}),
        meeting: meetingVisibility,
      },
      select: {
        id: true,
        meetingId: true,
        reference: true,
        title: true,
        archivedAt: true,
        description: true,
        archivedByName: true,
        meeting: { select: { title: true } },
      },
    })

    for (const d of decisions) {
      if (!d.archivedAt) continue
      items.push({
        type: "DECISION",
        id: d.id,
        meetingId: d.meetingId,
        title: d.title,
        reference: d.reference,
        archivedAt: d.archivedAt.toISOString(),
        archivedByName: d.archivedByName,
        meetingTitle: d.meeting.title,
        archivedAtMs: d.archivedAt.getTime(),
        searchableText: normalizeArchiveText(
          `${d.reference} ${d.title} ${d.description} ${d.meeting.title}`
        ),
      })
    }
  }

  // 2. Procès-verbaux archivés (et documents de type MINUTES si filtre MINUTES)
  if (!params.type || params.type === "MINUTES") {
    const minutesRows = await db.meetingMinutes.findMany({
      where: {
        status: "ARCHIVED",
        archivedAt: archivedAtFilter,
        ...(params.meetingId ? { meetingId: params.meetingId } : {}),
        AND: [buildMinutesVisibilityWhere(actor)],
      },
      select: {
        id: true,
        meetingId: true,
        reference: true,
        summary: true,
        nextSteps: true,
        archivedAt: true,
        archivedByName: true,
        officialSnapshot: true,
      },
    })

    for (const m of minutesRows) {
      if (!m.archivedAt) continue
      const meetingTitle = readMinutesMeetingTitle(m.officialSnapshot)
      const title = meetingTitle ? `PV — ${meetingTitle}` : m.reference
      const snapshotStr = m.officialSnapshot
        ? JSON.stringify(m.officialSnapshot)
        : ""
      items.push({
        type: "MINUTES",
        id: m.id,
        meetingId: m.meetingId,
        title,
        reference: m.reference,
        archivedAt: m.archivedAt.toISOString(),
        archivedByName: m.archivedByName,
        meetingTitle,
        archivedAtMs: m.archivedAt.getTime(),
        searchableText: normalizeArchiveText(
          `${m.reference} ${title} ${m.summary} ${m.nextSteps} ${snapshotStr}`
        ),
      })
    }
  }

  // 3. Documents archivés (inclus dans type=DOCUMENT ou type=MINUTES si type doc = MINUTES)
  if (!params.type || params.type === "DOCUMENT" || params.type === "MINUTES") {
    const docs = await db.document.findMany({
      where: {
        AND: [buildDocumentVisibilityWhere(actor)],
        status: "ARCHIVED",
        archivedAt: archivedAtFilter,
        ...(params.meetingId ? { meetingId: params.meetingId } : {}),
        ...(params.type === "MINUTES" ? { type: "MINUTES" } : {}),
      },
      select: {
        id: true,
        meetingId: true,
        reference: true,
        title: true,
        type: true,
        description: true,
        archivedAt: true,
        archivedByName: true,
        meeting: { select: { title: true } },
      },
    })

    for (const doc of docs) {
      if (!doc.archivedAt) continue
      items.push({
        type: "DOCUMENT",
        id: doc.id,
        meetingId: doc.meetingId,
        title: doc.title,
        documentType: doc.type,
        reference: doc.reference,
        archivedAt: doc.archivedAt.toISOString(),
        archivedByName: doc.archivedByName,
        meetingTitle: doc.meeting?.title ?? null,
        archivedAtMs: doc.archivedAt.getTime(),
        searchableText: normalizeArchiveText(
          `${doc.reference} ${doc.title} ${doc.description} ${doc.meeting?.title ?? ""}`
        ),
      })
    }
  }

  // Filtre de recherche normalisé
  const normalizedQuery = params.q ? normalizeArchiveText(params.q) : ""
  const filtered = normalizedQuery
    ? items.filter((item) => item.searchableText.includes(normalizedQuery))
    : items

  // Tri stable : instant d'archivage décroissant, puis type, puis UUID
  filtered.sort((a, b) => {
    if (b.archivedAtMs !== a.archivedAtMs) {
      return b.archivedAtMs - a.archivedAtMs
    }
    if (a.type !== b.type) {
      return a.type.localeCompare(b.type)
    }
    return a.id.localeCompare(b.id)
  })

  const total = filtered.length
  const start = (params.page - 1) * params.pageSize
  const pageRows = filtered
    .slice(start, start + params.pageSize)
    .map(({ searchableText: _text, archivedAtMs: _ms, ...entry }) => entry)

  return { total, rows: pageRows }
}
