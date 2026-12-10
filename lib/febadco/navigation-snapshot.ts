import { createHash, createHmac, timingSafeEqual } from "node:crypto"
// @ts-expect-error Explicit extension required by the Node test runner.
import { can, routeBlocks } from "./auth/authorization.ts"
import type { AuthBlock, Principal } from "./auth/schema.ts"

export const NAVIGATION_COOKIE = "febadco_navigation"
const BLOCKS: readonly AuthBlock[] = ["AUT-ADM", "AUT-SPT", "AUT-COM"]
const PURPOSE = "febadco-navigation-display-v1:"

export type NavigationDisplay = {
  readBlocks: AuthBlock[]
  superAdmin: boolean
}

type SnapshotPayload = {
  session: string
  expires: number
  readable: boolean[]
  superAdmin: boolean
}

const sessionHash = (token: string) => createHash("sha256").update(token).digest("hex")
const signSnapshot = (value: string, secret: string) =>
  createHmac("sha256", secret).update(PURPOSE + value).digest()

/**
 * Affichage uniquement : cet instantané signé ne doit jamais servir à autoriser
 * une page, une API ou une mutation.
 */
export function createNavigationSnapshot(input: {
  principal: Principal
  sessionToken: string
  expires: number
  secret: string
}): string {
  const { principal } = input
  const snapshot: SnapshotPayload = {
    session: sessionHash(input.sessionToken),
    expires: input.expires,
    readable: BLOCKS.map((block) => can(principal, [block], "READ")),
    superAdmin:
      principal.user.status === "ACTIF" &&
      !principal.user.mustChangePassword &&
      principal.user.superAdmin &&
      principal.user.type !== "VIEWER",
  }
  const encoded = Buffer.from(JSON.stringify(snapshot), "utf8").toString("base64url")
  return `${encoded}.${signSnapshot(encoded, input.secret).toString("base64url")}`
}

export function readNavigationSnapshot(input: {
  value?: string
  sessionToken?: string
  secret?: string
  nowSeconds?: number
}): NavigationDisplay | null {
  if (!input.value || !input.sessionToken || !input.secret || input.value.length > 1500) return null
  try {
    const parts = input.value.split(".")
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null
    const [encoded, signature] = parts
    const actual = Buffer.from(signature, "base64url")
    const expected = signSnapshot(encoded, input.secret)
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
    const snapshot = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<SnapshotPayload>
    if (
      snapshot.session !== sessionHash(input.sessionToken) ||
      typeof snapshot.expires !== "number" ||
      !Number.isSafeInteger(snapshot.expires) ||
      snapshot.expires <= (input.nowSeconds ?? Math.floor(Date.now() / 1000))
    ) {
      return null
    }
    if (
      !Array.isArray(snapshot.readable) ||
      snapshot.readable.length !== BLOCKS.length ||
      snapshot.readable.some((item) => typeof item !== "boolean") ||
      typeof snapshot.superAdmin !== "boolean"
    ) {
      return null
    }
    const readBlocks = BLOCKS.filter((_, index) => snapshot.readable![index])
    return { readBlocks, superAdmin: snapshot.superAdmin }
  } catch {
    return null
  }
}

function hasControlOrBackslash(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code < 32 || code === 127 || code === 92) return true
  }
  return false
}

export function unavailableReturnPath(value?: unknown): string {
  if (typeof value !== "string" || !value || value.length > 2048) return "/"
  if (!value.startsWith("/") || value.startsWith("//") || hasControlOrBackslash(value)) return "/"
  try {
    const parsed = new URL(value, "https://navigation.invalid")
    if (parsed.origin !== "https://navigation.invalid") return "/"
    if (parsed.pathname.startsWith("/api/") || routeBlocks(parsed.pathname) === null) return "/"
    return parsed.pathname + parsed.search
  } catch {
    return "/"
  }
}

export function unavailableRedirectUrl(path: string, search = ""): string {
  const safeSearch = typeof search === "string" && search.startsWith("?") ? search : ""
  const target = unavailableReturnPath(path + safeSearch)
  return `/service-indisponible?retour=${encodeURIComponent(target)}`
}
