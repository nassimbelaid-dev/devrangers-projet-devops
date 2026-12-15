import type {
  PatchProfileInput,
  ProfileDto,
} from "@backend/modules/profile/profile.dto"

import { apiRequest } from "./client"

export type {
  PatchProfileInput,
  ProfileDto,
} from "@backend/modules/profile/profile.dto"

export const getProfile = (signal?: AbortSignal) =>
  apiRequest<ProfileDto>("/me/profile", { signal })

export const updateProfile = (json: PatchProfileInput) =>
  apiRequest<ProfileDto>("/me/profile", { method: "PATCH", json })
