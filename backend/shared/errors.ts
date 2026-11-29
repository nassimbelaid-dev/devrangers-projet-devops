/**
 * Erreur applicative portant son statut HTTP et un code stable.
 * Les messages sont destinés à l'utilisateur : jamais de SQL, de stack ni de secret.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {}
  ) {
    super(message)
    this.name = "AppError"
  }
}

export const Errors = {
  validation: (message = "Données invalides.") =>
    new AppError(400, "VALIDATION_ERROR", message),
  malformedJson: () =>
    new AppError(400, "MALFORMED_JSON", "Corps JSON mal formé."),
  /** Session absente, invalide, expirée ou révoquée. */
  unauthenticated: () =>
    new AppError(401, "UNAUTHENTICATED", "Authentification requise."),
  /** Échec de connexion : message volontairement identique pour tous les cas. */
  invalidCredentials: () =>
    new AppError(401, "INVALID_CREDENTIALS", "Identifiants incorrects."),
  forbidden: (message = "Action non autorisée pour votre rôle.") =>
    new AppError(403, "FORBIDDEN", message),
  originForbidden: () =>
    new AppError(
      403,
      "ORIGIN_FORBIDDEN",
      "Origine de la requête non autorisée."
    ),
  payloadTooLarge: () =>
    new AppError(413, "PAYLOAD_TOO_LARGE", "Corps de requête trop volumineux."),
  unsupportedMediaType: () =>
    new AppError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Content-Type attendu : application/json."
    ),
  tooManyAttempts: (retryAfterSeconds: number) =>
    new AppError(
      429,
      "TOO_MANY_ATTEMPTS",
      "Trop de tentatives. Réessayez plus tard.",
      { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) }
    ),
  serviceBusy: () =>
    new AppError(503, "SERVICE_BUSY", "Service momentanément saturé.", {
      "Retry-After": "2",
    }),
  internal: () => new AppError(500, "INTERNAL_ERROR", "Erreur interne."),
}
