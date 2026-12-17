const API_BASE = "/api/v1"

export type ApiPage<T> = {
  data: T[]
  page: { number: number; size: number; total: number }
}

type ErrorBody = {
  code: string
  message: string
  requestId?: string
  details?: { path: string; issue: string }[]
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly info: ErrorBody,
    readonly retryAfter: string | null = null
  ) {
    super(info.message)
    this.name = "ApiError"
  }

  get code() {
    return this.info.code
  }
}

type ApiOptions = Omit<RequestInit, "body" | "credentials" | "cache"> &
  ({ json?: unknown; form?: never } | { form: FormData; json?: never })

async function request(
  path: `/${string}`,
  { json, form, ...options }: ApiOptions = {},
  accept = "application/json"
) {
  const headers = new Headers(options.headers)
  headers.set("Accept", accept)
  if (json !== undefined) headers.set("Content-Type", "application/json")
  if (form) headers.delete("Content-Type")
  const timeout = AbortSignal.timeout(
    form || accept === "*/*" ? 60_000 : 15_000
  )
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body: json === undefined ? form : JSON.stringify(json),
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout,
    })
  } catch {
    throw new ApiError(0, {
      code: "NETWORK_ERROR",
      message: "Service indisponible.",
    })
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const error = body?.error
    throw new ApiError(
      response.status,
      typeof error?.code === "string" && typeof error?.message === "string"
        ? error
        : { code: "HTTP_ERROR", message: "La requête a échoué." },
      response.headers.get("Retry-After")
    )
  }
  return response
}

async function requestEnvelope(
  path: `/${string}`,
  options?: ApiOptions
): Promise<{ data: unknown; page?: unknown } | undefined> {
  const response = await request(path, options)
  if (response.status === 204) return undefined
  const body = await response.json().catch(() => null)
  if (!body || typeof body !== "object" || !("data" in body)) {
    throw new ApiError(response.status, {
      code: "INVALID_RESPONSE",
      message: "Réponse inattendue du service.",
    })
  }
  return body
}

export async function apiBlobRequest(path: `/${string}`, signal?: AbortSignal) {
  const response = await request(path, { signal }, "*/*")
  return response.blob()
}

export async function apiRequest<T>(path: `/${string}`, options?: ApiOptions) {
  const body = await requestEnvelope(path, options)
  return body?.data as T
}

export async function apiPageRequest<T>(
  path: `/${string}`,
  options?: ApiOptions
): Promise<ApiPage<T>> {
  const body = await requestEnvelope(path, options)
  const page = body?.page as Partial<ApiPage<T>["page"]> | undefined
  const { number, size, total } = page ?? {}
  if (
    !Array.isArray(body?.data) ||
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number < 1 ||
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    typeof total !== "number" ||
    !Number.isSafeInteger(total) ||
    total < 0
  ) {
    throw new ApiError(200, {
      code: "INVALID_RESPONSE",
      message: "Réponse inattendue du service.",
    })
  }
  return { data: body.data as T[], page: { number, size, total } }
}
