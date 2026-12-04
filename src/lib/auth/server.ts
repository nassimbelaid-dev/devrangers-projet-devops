import { cache } from "react"
import { headers } from "next/headers"
import { errorResponse } from "@backend/http/response"
import { AppError } from "@backend/shared/errors"

import {
  getCurrentUser,
  requireActor,
} from "@backend/modules/auth/auth.service"

export const getPageSession = cache(async () => {
  const requestHeaders = await headers()
  const request = new Request("http://localhost", { headers: requestHeaders })
  try {
    return {
      user: getCurrentUser(await requireActor(request)),
      unavailable: false,
    }
  } catch (error) {
    if (error instanceof AppError && error.code === "UNAUTHENTICATED") {
      return { user: null, unavailable: false }
    }
    errorResponse(error, crypto.randomUUID())
    return { user: null, unavailable: true }
  }
})
