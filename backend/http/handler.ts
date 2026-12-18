import type { ZodType, ZodTypeDef } from "zod"
import type { Actor } from "../modules/auth/auth.dto"
import type { Capability } from "../modules/auth/permissions"
import type { PageMetadata } from "./response"

import { getEnv } from "../config/env"
import { requireActor } from "../modules/auth/auth.service"
import { requireCapability } from "../modules/auth/permissions"
import {
  buildClearedSessionCookie,
  readSessionToken,
} from "../modules/auth/session"
import { Errors } from "../shared/errors"
import {
  emptyResponse,
  errorResponse,
  jsonResponse,
  privateResponse,
} from "./response"

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])
const DEFAULT_MAX_BODY_BYTES = 16 * 1024

type RouteParams = Record<string, string | string[] | undefined>
type RouteContext = { params: Promise<RouteParams> }

export type HandlerResult = {
  /** 200 par défaut si `data` est présent, 204 sinon. */
  status?: number
  data?: unknown
  page?: PageMetadata
  setCookies?: readonly string[]
}

type BaseContext<TBody> = {
  request: Request
  requestId: string
  params: RouteParams
  ip: string | null
  body: TBody
}

type HandlerOptions<TBody> = {
  /** Schéma Zod strict du corps JSON ; absent = aucune lecture de corps. */
  body?: ZodType<TBody, ZodTypeDef, unknown>
  maxBodyBytes?: number
}

/** IP client : lue dans X-Forwarded-For uniquement derrière un proxy de confiance. */
function clientIp(request: Request): string | null {
  if (!getEnv().trustProxy) return null
  const forwarded = request.headers.get("x-forwarded-for")
  // Dernière entrée = celle ajoutée par notre proxy ; les précédentes sont falsifiables.
  const last = forwarded?.split(",").pop()?.trim()
  return last && last.length <= 64 ? last : null
}

function assertAllowedOrigin(request: Request) {
  if (!WRITE_METHODS.has(request.method.toUpperCase())) return
  if (request.headers.get("origin") !== getEnv().appOrigin)
    throw Errors.originForbidden()
}

export function requestMediaType(request: Request) {
  return request.headers
    .get("content-type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase()
}

export async function assertEmptyBody(request: Request, message: string) {
  const reader = request.body?.getReader()
  if (!reader) return
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      if (value.byteLength > 0) {
        void reader.cancel().catch(() => undefined)
        throw Errors.validation(message)
      }
    }
  } finally {
    reader.releaseLock()
  }
}

async function readBoundedBody(request: Request, maxBytes: number) {
  const declared = Number(request.headers.get("content-length"))
  if (Number.isFinite(declared) && declared > maxBytes)
    throw Errors.payloadTooLarge()
  if (!request.body) throw Errors.validation("Corps de requête requis.")

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      void reader.cancel().catch(() => undefined)
      throw Errors.payloadTooLarge()
    }
    chunks.push(value)
  }

  return Buffer.concat(chunks)
}

export async function readJsonBody(
  request: Request,
  maxBytes = DEFAULT_MAX_BODY_BYTES
): Promise<unknown> {
  if (requestMediaType(request) !== "application/json")
    throw Errors.unsupportedMediaType()
  const bytes = await readBoundedBody(request, maxBytes)
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    throw Errors.malformedJson()
  }
  try {
    return JSON.parse(text)
  } catch {
    throw Errors.malformedJson()
  }
}

export async function readMultipartBody(request: Request, maxBytes: number) {
  if (requestMediaType(request) !== "multipart/form-data") {
    throw Errors.unsupportedMediaType(
      "Content-Type attendu : multipart/form-data."
    )
  }
  const bytes = await readBoundedBody(request, maxBytes)
  try {
    return await new Response(bytes, {
      headers: { "Content-Type": request.headers.get("content-type")! },
    }).formData()
  } catch {
    throw Errors.validation("Corps multipart invalide.")
  }
}

type Core<TBody, TContext> = {
  options: HandlerOptions<TBody> & {
    capability?: Capability
    authenticated: boolean
  }
  run: (context: TContext) => Promise<HandlerResult | Response>
}

function build<TBody, TContext extends BaseContext<TBody>>({
  options,
  run,
}: Core<TBody, TContext>) {
  return async (
    request: Request,
    routeContext?: RouteContext
  ): Promise<Response> => {
    const requestId = crypto.randomUUID()
    const hadSessionCookie = readSessionToken(request) !== null
    try {
      // 1. Origine des écritures, avant toute lecture de corps ou accès base.
      assertAllowedOrigin(request)

      // 2. Authentification et rôle, avant de lire le corps.
      let actor: Actor | undefined
      if (options.authenticated) {
        actor = await requireActor(request)
        if (options.capability) requireCapability(actor, options.capability)
      }

      // 3. Corps limité, JSON strict, schéma Zod.
      let body = undefined as TBody
      if (options.body) {
        const raw = await readJsonBody(
          request,
          options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
        )
        body = options.body.parse(raw)
      }

      const params = (await routeContext?.params) ?? {}
      const result = await run({
        request,
        requestId,
        params,
        ip: clientIp(request),
        body,
        ...(actor ? { actor } : {}),
      } as unknown as TContext)

      if (result instanceof Response) return privateResponse(result, requestId)
      const data = result.data
      if (data === undefined) {
        return emptyResponse({
          status: result.status ?? 204,
          requestId,
          setCookies: result.setCookies,
        })
      }
      return jsonResponse(data, {
        status: result.status ?? 200,
        requestId,
        setCookies: result.setCookies,
        page: result.page,
      })
    } catch (error) {
      // Session invalide présentée par le navigateur : on efface le cookie devenu inutile.
      const clear =
        hadSessionCookie &&
        error instanceof Error &&
        "code" in error &&
        error.code === "UNAUTHENTICATED"
          ? [buildClearedSessionCookie()]
          : []
      return errorResponse(error, requestId, clear)
    }
  }
}

/** Route publique (ex. connexion, déconnexion) : origine, corps et validation. */
export function publicHandler<TBody = undefined>(
  options: HandlerOptions<TBody>,
  run: (context: BaseContext<TBody>) => Promise<HandlerResult>
) {
  return build<TBody, BaseContext<TBody>>({
    options: { ...options, authenticated: false },
    run,
  })
}

/** Route protégée : session valide, compte actif, capacité du rôle, puis votre cas d'usage. */
export function protectedHandler<TBody = undefined>(
  options: HandlerOptions<TBody> & { capability?: Capability },
  run: (
    context: BaseContext<TBody> & { actor: Actor }
  ) => Promise<HandlerResult | Response>
) {
  return build<TBody, BaseContext<TBody> & { actor: Actor }>({
    options: { ...options, authenticated: true },
    run,
  })
}
