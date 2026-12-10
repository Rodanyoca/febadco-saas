import "server-only"
import { cache } from "react"
import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { authConfiguration } from "./config"
import { authStore } from "./store"
import { authenticate, AuthFailure } from "./service"
import { can, routeBlocks } from "./authorization"
import { unavailableRedirectUrl } from "../navigation-snapshot"
import type { AuthBlock } from "./schema"

export const SESSION_COOKIE = "febadco_session"
export const getPrincipal = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  return authenticate(authStore, token, authConfiguration().secret)
})
export async function requireBlock(block: AuthBlock, action: "READ" | "WRITE" = "READ") {
  const principal = await getPrincipal()
  if (!can(principal, [block], action)) throw new AuthFailure("FORBIDDEN", 403)
  return principal
}
export async function guardPage(path: string) {
  try {
    const principal = await getPrincipal()
    if (principal.user.mustChangePassword && path !== "/activation") redirect("/activation")
    const blocks = routeBlocks(path)
    if (blocks === null || (blocks.length && !can(principal, blocks))) redirect("/acces-refuse")
    return principal
  } catch (error) {
    if (!(error instanceof AuthFailure)) {
      if (error instanceof Error && error.message.startsWith("AUTH_")) {
        const search = (await headers()).get("x-febadco-search") || ""
        redirect(unavailableRedirectUrl(path, search))
      }
      throw error
    }
    if (error.status === 503) {
      const search = (await headers()).get("x-febadco-search") || ""
      redirect(unavailableRedirectUrl(path, search))
    }
    if (error.status === 401) redirect("/login")
    redirect("/acces-refuse")
  }
}
