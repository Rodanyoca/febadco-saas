import { NextResponse } from "next/server"
import { authConfiguration } from "./config"
import { authStore } from "./store"
import { login, authenticate, changePassword, AuthFailure } from "./service"
import { readAuthJson } from "./request-body"
import { isMutationOriginAllowed } from "./request-origin"
import { createSessionToken, SESSION_TTL_SECONDS, verifySessionToken } from "./session-token"
import { publicUser, readBlocks } from "./authorization"
import { LOGIN_MESSAGES, validateLoginFields } from "./login-contract"
import { createNavigationSnapshot, NAVIGATION_COOKIE, readNavigationSnapshot } from "../navigation-snapshot"
import type { Principal } from "./schema"
import { randomUUID } from "node:crypto"
import { authDiagnostic } from "./diagnostics"

export const COOKIE = "febadco_session"
export const privateHeaders = { "Cache-Control": "private, no-store", "Pragma": "no-cache" }
const messages = {
  CREDENTIALS: LOGIN_MESSAGES.credentials,
  LIMIT: LOGIN_MESSAGES.rate,
  UNAVAILABLE: LOGIN_MESSAGES.service,
  SESSION: "Votre session a expiré. Reconnectez-vous.",
  FORBIDDEN: "Accès refusé.",
  INPUT: "Vérifiez les informations saisies. Pour un nouveau mot de passe, utilisez de 12 à 128 caractères et une valeur différente du mot de passe actuel.",
}
export function authError(error: unknown) {
  const failure = error instanceof AuthFailure ? error : new AuthFailure("UNAVAILABLE", 503)
  const retryAfterSeconds = failure.status === 429 ? failure.retryAfterSeconds : undefined
  const requestId = failure.status === 503 ? randomUUID() : undefined
  if (requestId) console.error("[febadco-auth]", JSON.stringify({ requestId, ...(failure.diagnostic || authDiagnostic(error, "auth.request")) }))
  return NextResponse.json(
    {
      ok: false,
      code: failure.code,
      error: messages[failure.code],
      ...(requestId ? { requestId } : {}),
      ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
    },
    {
      status: failure.status,
      headers: {
        ...privateHeaders,
        ...(requestId ? { "X-Request-Id": requestId } : {}),
        ...(retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : {}),
      },
    },
  )
}
function cookieValue(request: Request, name: string) {
  const values = (request.headers.get("cookie") || "").split(";").map(value => value.trim()).filter(value => value.startsWith(name + "="))
  return values.length === 1 ? values[0].slice(name.length + 1) : undefined
}
function token(request: Request) {
  return cookieValue(request, COOKIE)
}
async function session(response: NextResponse, principal: Principal, secret: string) {
  const nowSeconds = Math.floor(Date.now() / 1000)
  const sessionToken = await createSessionToken({ idUser: principal.user.id, sessionVersion: principal.user.version, secret, nowSeconds })
  const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: SESSION_TTL_SECONDS }
  response.cookies.set(COOKIE, sessionToken, cookieOptions)
  response.cookies.set(
    NAVIGATION_COOKIE,
    createNavigationSnapshot({ principal, sessionToken, expires: nowSeconds + SESSION_TTL_SECONDS, secret }),
    cookieOptions,
  )
  return response
}
export async function authGet(request: Request, action: string) {
  if (!["me", "session"].includes(action)) return NextResponse.json({ error: "Introuvable." }, { status: 404, headers: privateHeaders })
  try {
    const { secret } = authConfiguration()
    const sessionToken = token(request)
    const principal = await authenticate(authStore, sessionToken, secret)
    const response = NextResponse.json({ user: publicUser(principal) }, { headers: privateHeaders })
    if (sessionToken && !readNavigationSnapshot({ value: cookieValue(request, NAVIGATION_COOKIE), sessionToken, secret })) {
      const payload = await verifySessionToken({ token: sessionToken, secret })
      if (payload) {
        const remaining = Math.max(0, payload.exp - Math.floor(Date.now() / 1000))
        response.cookies.set(
          NAVIGATION_COOKIE,
          createNavigationSnapshot({ principal, sessionToken, expires: payload.exp, secret }),
          { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: remaining },
        )
      }
    }
    return response
  } catch (error) { return authError(error) }
}
export async function authPost(request: Request, action: string) {
  if (!isMutationOriginAllowed(request)) return authError(new AuthFailure("FORBIDDEN", 403))
  if (action === "logout") {
    const response = NextResponse.json({ ok: true }, { headers: privateHeaders })
    const clearOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 0 }
    response.cookies.set(COOKIE, "", clearOptions)
    response.cookies.set(NAVIGATION_COOKIE, "", clearOptions)
    return response
  }
  if (!["login", "activate", "change-password"].includes(action)) return NextResponse.json({ error: "Introuvable." }, { status: 404, headers: privateHeaders })
  try {
    if (!(request.headers.get("content-type") || "").startsWith("application/json")) throw new AuthFailure("INPUT", 400)
    let body: unknown
    try { body = await readAuthJson(request) } catch { throw new AuthFailure("INPUT", 400) }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new AuthFailure("INPUT", 400)
    const fields = body as Record<string, unknown>, { secret } = authConfiguration()
    if (action === "login") {
      if (typeof fields.email !== "string" || typeof fields.password !== "string") {
        return NextResponse.json({ ok: false, code: "INPUT", error: LOGIN_MESSAGES.validation }, { status: 400, headers: privateHeaders })
      }
      const fieldErrors = validateLoginFields(fields.email, fields.password)
      if (fieldErrors.email || fieldErrors.password) {
        return NextResponse.json(
          { ok: false, code: "INPUT", error: LOGIN_MESSAGES.validation, fields: fieldErrors },
          { status: 400, headers: privateHeaders },
        )
      }
      const principal = await login({ store: authStore, email: fields.email, password: fields.password, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unavailable", secret })
      const redirectTo = principal.user.mustChangePassword ? "/activation" : readBlocks(principal).length ? "/" : "/acces-refuse"
      return session(NextResponse.json({ ok: true, redirectTo }, { headers: privateHeaders }), principal, secret)
    }
    const principal = await authenticate(authStore, token(request), secret)
    if (action === "activate" && !principal.user.mustChangePassword) throw new AuthFailure("FORBIDDEN", 403)
    if (typeof fields.currentPassword !== "string" || typeof fields.newPassword !== "string" || fields.newPassword !== fields.confirmPassword) throw new AuthFailure("INPUT", 400)
    const user = await changePassword({ store: authStore, principal, current: fields.currentPassword, password: fields.newPassword })
    return session(NextResponse.json({ ok: true, redirectTo: "/" }, { headers: privateHeaders }), { user, grants: principal.grants }, secret)
  } catch (error) { return authError(error) }
}
