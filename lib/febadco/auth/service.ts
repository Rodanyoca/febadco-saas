import { createHmac, randomBytes, randomUUID } from "node:crypto"
// @ts-expect-error Explicit extension required by the Node test runner.
import { directory } from "./schema.ts"
import type { AuthStore, AuthRow, Principal, User } from "./schema.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { hashPassword, verifyPassword, isSupportedPasswordHash } from "./password.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { verifySessionToken } from "./session-token.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { authDiagnostic, type AuthDiagnostic } from "./diagnostics.ts"

export class AuthFailure extends Error {
  code: "CREDENTIALS" | "LIMIT" | "UNAVAILABLE" | "SESSION" | "FORBIDDEN" | "INPUT"
  status: number
  retryAfterSeconds?: number
  diagnostic?: AuthDiagnostic
  constructor(code: AuthFailure["code"], status: number, retryAfterSeconds?: number) {
    super(code)
    this.code = code
    this.status = status
    if (typeof retryAfterSeconds === "number" && Number.isSafeInteger(retryAfterSeconds) && retryAfterSeconds > 0) {
      this.retryAfterSeconds = retryAfterSeconds
    }
  }
}
let dummy: Promise<string> | undefined
const locks = new Set<string>()
async function exclusive<T>(key: string, action: () => Promise<T>): Promise<T> {
  if (locks.has(key) || locks.size >= 64) throw new AuthFailure("LIMIT", 429)
  locks.add(key)
  try { return await action() } finally { locks.delete(key) }
}
const signature = (value: string, secret: string) => createHmac("sha256", createHmac("sha256", secret).update("febadco-auth-telemetry-v1").digest()).update(value.trim().toLowerCase()).digest("hex")
const attemptWindow = 30 * 60 * 1000

async function audit(store: AuthStore, input: { userId?: string; action: string; result: "SUCCES" | "ECHEC"; requestId: string; now: Date }) {
  await store.append("JOURNAL_OPERATIONS", { id_operation: `OP-${randomUUID()}`, id_user: input.userId || "", action: input.action, type_objet: "SESSION", id_objet: input.userId || "", date_operation: input.now.toISOString(), resultat: input.result, request_id: input.requestId, details_non_sensibles: "" })
}
export async function authenticate(store: AuthStore, token: string | undefined, secret: string, now = new Date()): Promise<Principal> {
  const started = Date.now()
  if (!token) throw new AuthFailure("SESSION", 401)
  const payload = await verifySessionToken({ token, secret, nowSeconds: Math.floor(now.getTime() / 1000) })
  if (!payload) throw new AuthFailure("SESSION", 401)
  let data: Awaited<ReturnType<typeof directory>>
  try { data = await directory(store) } catch (error) {
    const failure = new AuthFailure("UNAVAILABLE", 503)
    failure.diagnostic = authDiagnostic(error, "session.directory")
    throw failure
  }
  const user = data.users.find(row => row.id === payload.id_user)
  if (!user || user.status !== "ACTIF" || user.version !== payload.session_version || !isSupportedPasswordHash(user.passwordHash) || (user.mustChangePassword && (!user.temporaryExpiresAt || Date.parse(user.temporaryExpiresAt) <= now.getTime()))) throw new AuthFailure("SESSION", 401)
  if (payload.exp <= Math.floor((now.getTime() + Date.now() - started) / 1000)) throw new AuthFailure("SESSION", 401)
  return { user, grants: data.grants.filter(grant => grant.userId === user.id) }
}

export async function login(input: { store: AuthStore; email: string; password: string; ip: string; secret: string; now?: Date }): Promise<Principal> {
  const email = input.email.trim().toLowerCase(), now = input.now || new Date()
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email) || !input.password || input.password.length > 256) throw new AuthFailure("INPUT", 400)
  const identifier = signature(email, input.secret)
  return exclusive(identifier, async () => {
    let stage = "login.snapshot"
    try {
      const [data, tables] = await Promise.all([directory(input.store), input.store.read(["AUTH_TENTATIVES"])])
      if (!tables.AUTH_TENTATIVES) throw new Error("AUTH_SOURCE_INCOMPLETE")
      const recent = tables.AUTH_TENTATIVES.rows.filter(row => row.identifiant_hash === identifier && Number.isFinite(Date.parse(row.date_tentative)) && Date.parse(row.date_tentative) <= now.getTime()).sort((a, b) => a.date_tentative.localeCompare(b.date_tentative))
      const lastSuccess = recent.findLastIndex(row => row.resultat === "SUCCES")
      const failures = recent.slice(lastSuccess + 1).filter(row => row.resultat === "ECHEC" && Date.parse(row.date_tentative) > now.getTime() - attemptWindow)
      const blocked = failures.length >= 10, requestId = randomUUID()
      const user = data.users.find(row => row.email === email)
      let accepted = false
      if (!blocked) {
        stage = "login.password"
        dummy ??= hashPassword(randomBytes(32).toString("base64url")).catch(error => { dummy = undefined; throw error })
        const fallback = await dummy
        const hash = user && isSupportedPasswordHash(user.passwordHash) ? user.passwordHash : fallback
        const matches = await verifyPassword(input.password, hash)
        accepted = Boolean(matches && user && isSupportedPasswordHash(user.passwordHash) && user.status === "ACTIF" && (!user.mustChangePassword || (user.temporaryExpiresAt && Date.parse(user.temporaryExpiresAt) > now.getTime())))
      }
      stage = "login.attempt"
      await input.store.append("AUTH_TENTATIVES", { id_tentative: `ATT-${randomUUID()}`, identifiant_hash: identifier, ip_hash: signature(input.ip, input.secret), date_tentative: now.toISOString(), resultat: blocked ? "REFUS_BLOCAGE_TEMPORAIRE" : accepted ? "SUCCES" : "ECHEC", request_id: requestId })
      stage = "login.audit"
      await audit(input.store, { userId: user?.id, action: "LOGIN", result: accepted ? "SUCCES" : "ECHEC", requestId, now })
      if (blocked) {
        const oldest = Date.parse(failures[0].date_tentative)
        const remainingSeconds = Number.isFinite(oldest)
          ? Math.max(1, Math.ceil((oldest + attemptWindow - now.getTime()) / 1000))
          : undefined
        throw new AuthFailure("LIMIT", 429, remainingSeconds)
      }
      if (!accepted || !user) throw new AuthFailure("CREDENTIALS", 401)
      stage = "login.user-update"
      await input.store.updateUser(user.id, { derniere_connexion: now.toISOString() }, { session_version: String(user.version), password_hash: user.passwordHash, statut: "ACTIF" })
      return { user, grants: data.grants.filter(grant => grant.userId === user.id) }
    } catch (error) {
      if (error instanceof AuthFailure) throw error
      const failure = new AuthFailure("UNAVAILABLE", 503)
      failure.diagnostic = authDiagnostic(error, stage)
      throw failure
    }
  })
}

export async function changePassword(input: { store: AuthStore; principal: Principal; current: string; password: string; now?: Date }): Promise<User> {
  return exclusive(`password:${input.principal.user.id}`, async () => {
    const now = input.now || new Date(), user = input.principal.user
    if (!input.current || input.current.length > 256 || input.current === input.password) throw new AuthFailure("INPUT", 400)
    try {
      const identifier = signature(`password:${user.id}`, user.passwordHash)
      const attempts = (await input.store.read(["AUTH_TENTATIVES"])).AUTH_TENTATIVES
      if (!attempts) throw new Error("AUTH_SOURCE_UNAVAILABLE")
      const recent = attempts.rows.filter(row => row.identifiant_hash === identifier && Date.parse(row.date_tentative) > now.getTime() - attemptWindow && Date.parse(row.date_tentative) <= now.getTime()).sort((a,b) => a.date_tentative.localeCompare(b.date_tentative))
      const failures = recent.slice(recent.findLastIndex(row => row.resultat === "SUCCES") + 1).filter(row => row.resultat === "ECHEC")
      if (failures.length >= 10) throw new AuthFailure("LIMIT", 429)
      const matches = await verifyPassword(input.current, user.passwordHash)
      await input.store.append("AUTH_TENTATIVES", { id_tentative: `ATT-${randomUUID()}`, identifiant_hash: identifier, ip_hash: "", date_tentative: now.toISOString(), resultat: matches ? "SUCCES" : "ECHEC", request_id: randomUUID() })
      if (!matches) throw new AuthFailure("CREDENTIALS", 401)
      let hash: string
      try { hash = await hashPassword(input.password) } catch (error) {
        if (error instanceof Error && error.name === "PasswordPolicyError") throw new AuthFailure("INPUT", 400)
        throw error
      }
      const updates: AuthRow = { password_hash: hash, doit_changer_mot_de_passe: "FALSE", date_expiration_acces_temporaire: "", date_modification_mot_de_passe: now.toISOString(), session_version: String(user.version + 1) }
      await input.store.updateUser(user.id, updates, { password_hash: user.passwordHash, session_version: String(user.version), statut: "ACTIF" })
      await audit(input.store, { userId: user.id, action: user.mustChangePassword ? "ACTIVATION" : "PASSWORD_CHANGE", result: "SUCCES", requestId: randomUUID(), now })
      return { ...user, version: user.version + 1, passwordHash: hash, mustChangePassword: false, temporaryExpiresAt: "" }
    } catch (error) {
      if (error instanceof AuthFailure) throw error
      throw new AuthFailure("UNAVAILABLE", 503)
    }
  })
}
