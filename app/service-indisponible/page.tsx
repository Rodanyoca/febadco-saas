import { cookies } from "next/headers"
import { ServiceUnavailable } from "@/components/dashboard/service-unavailable"
import { authConfiguration } from "@/lib/febadco/auth/config"
import { SESSION_COOKIE } from "@/lib/febadco/auth/server"
import { verifySessionToken } from "@/lib/febadco/auth/session-token"
import { NAVIGATION_COOKIE, readNavigationSnapshot, unavailableReturnPath } from "@/lib/febadco/navigation-snapshot"

export const dynamic = "force-dynamic"

export default async function ServiceUnavailablePage({
  searchParams,
}: {
  searchParams: Promise<{ retour?: string | string[] }>
}) {
  const { retour } = await searchParams
  const jar = await cookies()
  const sessionToken = jar.get(SESSION_COOKIE)?.value
  const navigationCookie = jar.get(NAVIGATION_COOKIE)?.value

  let secret = ""
  try {
    secret = authConfiguration().secret
  } catch {
    secret = ""
  }

  // Contexte d'affichage uniquement : aucune lecture de la source en panne et aucune autorisation métier.
  const validToken = sessionToken && secret ? await verifySessionToken({ token: sessionToken, secret }) : null
  const navigation = validToken
    ? readNavigationSnapshot({ value: navigationCookie, sessionToken, secret })
    : null

  return (
    <ServiceUnavailable
      navigationDisplay={navigation}
      hasSession={Boolean(validToken)}
      returnTo={unavailableReturnPath(retour)}
    />
  )
}
