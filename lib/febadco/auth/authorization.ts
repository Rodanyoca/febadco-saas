import type { Principal, AuthBlock } from "./schema.ts"

export function kinshasaDate(now = new Date()) { return new Date(now.getTime() + 3600000).toISOString().slice(0, 10) }
export function can(principal: Principal, blocks: readonly AuthBlock[], action: "READ" | "WRITE" = "READ", date = kinshasaDate()) {
  if (principal.user.status !== "ACTIF" || principal.user.mustChangePassword) return false
  if (principal.user.superAdmin) return true
  if (action === "WRITE" && principal.user.type !== "ADMIN") return false
  return principal.grants.some(grant => grant.userId === principal.user.id && blocks.includes(grant.block) && grant.status === "ACTIF" && grant.start <= date && (!grant.end || grant.end >= date))
}
export function readBlocks(principal: Principal) { return (["AUT-ADM", "AUT-SPT", "AUT-COM"] as const).filter(block => can(principal, [block])) }
export function routeBlocks(path: string): readonly AuthBlock[] | null {
  if (path === "/" || path === "/api/auth/me" || path === "/api/auth/session" || path === "/mon-compte" || path === "/activation" || path === "/acces-refuse") return []
  if (/^\/(?:api\/)?(?:activites|documents)(?:\/|$)/.test(path)) return ["AUT-ADM"]
  if (/^\/(?:api\/)?(?:ligues|ententes|clubs|athletes|coachs|arbitres|medecins|officiels|autres-acteurs|competitions)(?:\/|$)/.test(path) || path.startsWith("/api/febadco/actors/")) return ["AUT-SPT"]
  return null
}
export const publicUser = (principal: Principal) => ({ id: principal.user.id, name: principal.user.name, email: principal.user.email, type: principal.user.type, superAdmin: principal.user.superAdmin, mustChangePassword: principal.user.mustChangePassword, readBlocks: readBlocks(principal) })
