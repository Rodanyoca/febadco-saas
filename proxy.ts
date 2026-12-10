import { NextRequest, NextResponse } from "next/server"
import { authConfiguration } from "@/lib/febadco/auth/config"
import { verifySessionToken } from "@/lib/febadco/auth/session-token"
import { isMutationOriginAllowed, publicRequestOrigin } from "@/lib/febadco/auth/request-origin"
import { routeBlocks } from "@/lib/febadco/auth/authorization"
import { unavailableRedirectUrl } from "@/lib/febadco/navigation-snapshot"

const publicPaths = new Set(["/login", "/confidentialite", "/conditions-utilisation", "/service-indisponible", "/api/auth/login", "/api/auth/logout"])
const authPaths = new Set(["/api/auth/me", "/api/auth/session", "/api/auth/activate", "/api/auth/change-password"])
const supportedApi = /^\/api\/(?:febadco\/actors\/(?:athletes|coachs|arbitres|officiels|medecins|autres-acteurs)\/[^/]+|febadco\/actors\/athletes\/[^/]+\/edit|(?:ligues|ententes|clubs)(?:\/[^/]+)?)$/
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname, reading = ["GET", "HEAD", "OPTIONS"].includes(request.method)
  if (reading && (path.startsWith("/_next/") || ["/favicon.ico", "/Image%201.png", "/Image 1.png"].includes(path))) return NextResponse.next()
  const api = path.startsWith("/api/")
  const deny = (status: number, target = "/login") => {
    const response = api ? NextResponse.json({ error: status === 401 ? "Connexion requise." : status === 503 ? "Service momentanément indisponible." : "Accès refusé." }, { status }) : NextResponse.redirect(new URL(target, publicRequestOrigin(request)))
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }
  if (!isMutationOriginAllowed(request)) return deny(403, "/acces-refuse")
  const headers = new Headers(request.headers)
  headers.set("x-febadco-path", path)
  headers.set("x-febadco-search", request.nextUrl.search)
  if (publicPaths.has(path)) {
    const response = NextResponse.next({ request: { headers } }); response.headers.set("Cache-Control", "private, no-store"); return response
  }
  try {
    const token = request.cookies.get("febadco_session")?.value
    if (!token) return deny(401)
    if (!await verifySessionToken({ token, secret: authConfiguration().secret })) return deny(401)
    const athleteUpdate = request.method === "PATCH" && /^\/api\/febadco\/actors\/athletes\/[^/]+$/.test(path)
    if (!reading && !authPaths.has(path) && !athleteUpdate) return NextResponse.json({ error: "Les écritures de ce module FEBADCO ne sont pas encore activées." }, { status: 409, headers: { "Cache-Control": "private, no-store" } })
    if ((api && !authPaths.has(path) && !supportedApi.test(path)) || (!api && routeBlocks(path) === null)) return deny(403, "/acces-refuse")
    const response = NextResponse.next({ request: { headers } })
    response.headers.set("Cache-Control", "private, no-store")
    return response
  } catch { return deny(503, unavailableRedirectUrl(path, request.nextUrl.search)) }
}
export const config = { matcher: ["/:path*"] }
