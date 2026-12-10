"use client"

import { createContext, useContext, useEffect, useRef, useState } from "react"

export type PublicSession = {
  id: string
  name: string
  email: string
  type: string
  superAdmin: boolean
  mustChangePassword: boolean
  readBlocks: string[]
}

export type NavigationDisplayState = {
  readBlocks: string[]
  superAdmin: boolean
}

const NAV_DISPLAY_STORAGE_KEY = "febadco:nav-display"

export function clearNavigationDisplayCache() {
  try {
    window.sessionStorage.removeItem(NAV_DISPLAY_STORAGE_KEY)
  } catch {
    // Ignore storage unavailability (private mode / SSR).
  }
}

function readCachedNavigationDisplay(): NavigationDisplayState | null {
  try {
    const raw = window.sessionStorage.getItem(NAV_DISPLAY_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<NavigationDisplayState>
    if (
      !Array.isArray(parsed.readBlocks) ||
      parsed.readBlocks.some((item) => typeof item !== "string") ||
      typeof parsed.superAdmin !== "boolean"
    ) {
      return null
    }
    return { readBlocks: parsed.readBlocks, superAdmin: parsed.superAdmin }
  } catch {
    return null
  }
}

function writeCachedNavigationDisplay(value: NavigationDisplayState) {
  try {
    window.sessionStorage.setItem(NAV_DISPLAY_STORAGE_KEY, JSON.stringify(value))
  } catch {
    // Ignore storage unavailability.
  }
}

const SessionContext = createContext<PublicSession | null>(null)
const LastNavigationContext = createContext<NavigationDisplayState | null>(null)

export function SessionProvider({
  user,
  needsNavigationCookie = false,
  children,
}: {
  user: PublicSession | null
  needsNavigationCookie?: boolean
  children: React.ReactNode
}) {
  const [cachedDisplay, setCachedDisplay] = useState<NavigationDisplayState | null>(null)
  const syncedCookie = useRef(false)

  const currentDisplay: NavigationDisplayState | null = user
    ? { readBlocks: user.readBlocks, superAdmin: user.superAdmin && !user.mustChangePassword }
    : cachedDisplay

  useEffect(() => {
    if (user) {
      const next = { readBlocks: user.readBlocks, superAdmin: user.superAdmin && !user.mustChangePassword }
      writeCachedNavigationDisplay(next)
      if (needsNavigationCookie && !syncedCookie.current) {
        syncedCookie.current = true
        void fetch("/api/auth/session", { credentials: "same-origin" }).catch(() => {})
      }
      return
    }
    const stored = readCachedNavigationDisplay()
    if (stored) {
      setCachedDisplay(stored)
    }
  }, [user, needsNavigationCookie])

  return (
    <SessionContext.Provider value={user}>
      <LastNavigationContext.Provider value={currentDisplay}>{children}</LastNavigationContext.Provider>
    </SessionContext.Provider>
  )
}

export const useSessionUser = () => useContext(SessionContext)
export const useLastNavigationDisplay = () => useContext(LastNavigationContext)
