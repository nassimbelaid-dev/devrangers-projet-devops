import { ZodError } from "zod"

import { AppError, Errors } from "../shared/errors"

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const

export type PageMetadata = { number: number; size: number; total: number }

type ResponseOptions = {
  status?: number
  requestId: string
  setCookies?: readonly string[]
  headers?: Readonly<Record<string, string>>
  page?: PageMetadata
}

function buildHeaders(options: ResponseOptions, json: boolean) {
  const headers = new Headers(BASE_HEADERS)
  headers.set("X-Request-Id", options.requestId)
  if (json) headers.set("Content-Type", "application/json; charset=utf-8")
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    headers.set(name, value)
  }
  for (const cookie of options.setCookies ?? [])
    headers.append("Set-Cookie", cookie)
  return headers
}

/** Réponse de succès : `{ "data": ... }`. */
export function jsonResponse(data: unknown, options: ResponseOptions) {
  const body = options.page ? { data, page: options.page } : { data }
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers: buildHeaders(options, true),
  })
}

/** Réponse sans contenu (204). */
export function emptyResponse(options: ResponseOptions) {
  return new Response(null, {
    status: options.status ?? 204,
    headers: buildHeaders(options, false),
  })
}

export function privateResponse(response: Response, requestId: string) {
  const headers = new Headers(response.headers)
  for (const [name, value] of buildHeaders({ requestId }, false)) {
    headers.set(name, value)
  }
  return new Response(response.body, { status: response.status, headers })
}

/** Format d'erreur unique : `{ "error": { code, message, requestId } }`. */
export function errorResponse(
  error: unknown,
  requestId: string,
  setCookies: readonly string[] = []
) {
  let appError: AppError
  let details: { path: string; issue: string }[] | undefined

  if (error instanceof AppError) {
    appError = error
  } else if (error instanceof ZodError) {
    appError = Errors.validation()
    // Chemins et types d'erreur seulement : jamais les valeurs reçues.
    details = error.issues.map((issue) => ({
      path: issue.path.join("."),
      issue: issue.code,
    }))
  } else {
    appError = Errors.internal()
    // Journal technique sûr : ni message (peut contenir des paramètres), ni stack.
    const name = error instanceof Error ? error.name : typeof error
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code: unknown }).code)
        : undefined
    console.error(
      JSON.stringify({
        level: "error",
        requestId,
        name,
        code,
        event: "unhandled",
      })
    )
  }

  return new Response(
    JSON.stringify({
      error: {
        code: appError.code,
        message: appError.message,
        requestId,
        ...(details ? { details } : {}),
      },
    }),
    {
      status: appError.status,
      headers: buildHeaders(
        { requestId, headers: appError.headers, setCookies },
        true
      ),
    }
  )
}
