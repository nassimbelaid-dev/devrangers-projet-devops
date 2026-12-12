"use client"

import { useEffect, useState } from "react"

type Loader<T> = (signal: AbortSignal) => Promise<T>
type QueryResult<T> =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | { status: "ready"; data: T }

export function useCommitteeQuery<T>(load: Loader<T>, revision: number) {
  const [attempt, setAttempt] = useState(0)
  const [response, setResponse] = useState<{
    load: Loader<T>
    revision: number
    attempt: number
    result: QueryResult<T>
  }>()

  useEffect(() => {
    const controller = new AbortController()
    function settle(result: QueryResult<T>) {
      if (!controller.signal.aborted)
        setResponse({ load, revision, attempt, result })
    }

    void load(controller.signal).then(
      (data) => settle({ status: "ready", data }),
      (error: unknown) => settle({ status: "error", error })
    )
    return () => controller.abort()
  }, [load, revision, attempt])

  const result: QueryResult<T> =
    response?.load === load &&
    response.revision === revision &&
    response.attempt === attempt
      ? response.result
      : { status: "loading" }

  return { ...result, retry: () => setAttempt((current) => current + 1) }
}
