/**
 * Contrat public de connexion FEBADCO partagé entre client et serveur.
 * Module pur sans dépendance Node ni lecture de données utilisateurs.
 */

export const LOGIN_MAX_EMAIL_LENGTH = 254
export const LOGIN_MAX_PASSWORD_LENGTH = 256
export const LOGIN_ALLOWED_REDIRECTS = ["/", "/activation", "/acces-refuse"] as const

export const LOGIN_MESSAGES = {
  emailRequired: "Saisissez votre adresse e-mail.",
  emailInvalid: "Saisissez une adresse e-mail valide.",
  passwordRequired: "Saisissez votre mot de passe.",
  passwordTooLong: "Le mot de passe est trop long.",
  validation: "Vérifiez les champs du formulaire.",
  credentials: "Adresse e-mail ou mot de passe incorrect. Vérifiez votre saisie.",
  rate: "Trop de tentatives. Réessayez plus tard.",
  network: "Connexion impossible. Vérifiez votre connexion et réessayez.",
  service: "Le service de connexion est momentanément indisponible. Réessayez dans quelques instants.",
} as const

export type LoginFieldErrors = Partial<Record<"email" | "password", string>>

export type LoginClientFailure = {
  kind: "validation" | "credentials" | "rate" | "network" | "service"
  retryAt?: number
}

export function normalizeLoginEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : ""
}

export function validateLoginFields(email: unknown, password: unknown): LoginFieldErrors {
  const normalized = normalizeLoginEmail(email)
  const errors: LoginFieldErrors = {}
  if (!normalized) errors.email = LOGIN_MESSAGES.emailRequired
  else if (normalized.length > LOGIN_MAX_EMAIL_LENGTH || !/^\S+@\S+\.\S+$/.test(normalized)) {
    errors.email = LOGIN_MESSAGES.emailInvalid
  }
  if (typeof password !== "string" || password.length === 0) errors.password = LOGIN_MESSAGES.passwordRequired
  else if (password.length > LOGIN_MAX_PASSWORD_LENGTH) errors.password = LOGIN_MESSAGES.passwordTooLong
  return errors
}

export function loginResponseFailure(
  status: number,
  payload: unknown,
  retryAfter: string | null,
  now = Date.now(),
): { failure: LoginClientFailure; fields: LoginFieldErrors } {
  const body = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {}
  if (status === 401) return { failure: { kind: "credentials" }, fields: {} }
  if (status === 429) {
    const trimmedHeader = retryAfter?.trim() || ""
    const headerSeconds = /^\d+$/.test(trimmedHeader) ? Number(trimmedHeader) : NaN
    const bodySeconds = typeof body.retryAfterSeconds === "number" ? body.retryAfterSeconds : NaN
    const seconds = Number.isSafeInteger(headerSeconds) && headerSeconds > 0
      ? headerSeconds
      : Number.isSafeInteger(bodySeconds) && bodySeconds > 0
        ? bodySeconds
        : NaN
    const retryAt = Number.isSafeInteger(seconds) && seconds > 0
      ? now + seconds * 1000
      : trimmedHeader
        ? Date.parse(trimmedHeader)
        : NaN
    return {
      failure: {
        kind: "rate",
        ...(Number.isFinite(retryAt) && retryAt > now && retryAt <= 8.64e15 ? { retryAt } : {}),
      },
      fields: {},
    }
  }
  if (status === 400) {
    const fields: LoginFieldErrors = {}
    const allowed: readonly string[] = [
      LOGIN_MESSAGES.emailRequired,
      LOGIN_MESSAGES.emailInvalid,
      LOGIN_MESSAGES.passwordRequired,
      LOGIN_MESSAGES.passwordTooLong,
    ]
    const raw = body.fields && typeof body.fields === "object" ? (body.fields as Record<string, unknown>) : {}
    for (const key of ["email", "password"] as const) {
      if (typeof raw[key] === "string" && allowed.includes(raw[key])) fields[key] = raw[key]
    }
    return { failure: { kind: "validation" }, fields }
  }
  return { failure: { kind: "service" }, fields: {} }
}

export function formatLoginFailureMessage(failure: LoginClientFailure): string {
  const base = LOGIN_MESSAGES[failure.kind]
  if (failure.kind === "rate" && typeof failure.retryAt === "number" && Number.isFinite(failure.retryAt)) {
    const formatted = new Date(failure.retryAt).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
    return `${base} Nouvelle tentative possible à ${formatted}.`
  }
  return base
}

export function normalizeLoginDestination(redirectTo: unknown): (typeof LOGIN_ALLOWED_REDIRECTS)[number] | null {
  if (typeof redirectTo !== "string") return null
  return (LOGIN_ALLOWED_REDIRECTS as readonly string[]).includes(redirectTo)
    ? (redirectTo as (typeof LOGIN_ALLOWED_REDIRECTS)[number])
    : null
}
