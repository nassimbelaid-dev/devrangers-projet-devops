import { z } from "zod"

import { actionIdSchema } from "./actions.dto"

const snapshotV1 = z
  .object({ actions: z.array(z.unknown()) })
  .or(
    z
      .object({
        decisions: z.array(z.object({ actions: z.array(z.unknown()) })),
      })
      .transform(({ decisions }) => ({
        actions: decisions.flatMap(({ actions }) => actions),
      }))
  )
const actionReference = z.object({ id: actionIdSchema })

/** Format de capture partagé par la conservation des actions et la signature des PV. */
export function readMinutesActionIds(
  version: number | null,
  snapshot: unknown
) {
  const ids = new Set<string>()
  if (version !== 1) return { ids, complete: false }

  const parsed = snapshotV1.safeParse(snapshot)
  if (!parsed.success) return { ids, complete: false }

  let complete = true
  for (const entry of parsed.data.actions) {
    const reference = actionReference.safeParse(entry)
    if (reference.success) ids.add(reference.data.id)
    else complete = false
  }
  return { ids, complete }
}
