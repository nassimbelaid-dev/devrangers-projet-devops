import type {
  SessionUserDto,
  SignInInput,
  SignInResultDto,
} from "@backend/modules/auth/auth.dto"

import { apiRequest } from "./client"

export type { SessionUserDto } from "@backend/modules/auth/auth.dto"
export type { Capability } from "@backend/modules/auth/permissions"

export const signIn = (credentials: SignInInput) =>
  apiRequest<SignInResultDto>("/auth/sign-in", {
    method: "POST",
    json: credentials,
  })

export const getSessionUser = () => apiRequest<SessionUserDto>("/me")

export const signOut = () =>
  apiRequest<void>("/auth/sign-out", { method: "POST" })
