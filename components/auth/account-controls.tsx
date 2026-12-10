"use client"

import { useRef, useState } from "react"
import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { clearNavigationDisplayCache, useSessionUser } from "./session-context"

export function AccountControls({ forceShow = false }: { forceShow?: boolean } = {}) {
  const user = useSessionUser()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const locked = useRef(false)

  if (!user && !forceShow) return null

  const logout = async () => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError(false)
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        signal: AbortSignal.timeout(20000),
      })
      if (!response.ok) throw new Error("logout")
      clearNavigationDisplayCache()
      window.location.replace("/login")
    } catch {
      setError(true)
      setBusy(false)
      locked.current = false
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-3">
      {error && (
        <span role="alert" className="text-xs text-destructive">
          Réessayez.
        </span>
      )}
      <Button
        variant="outline"
        onClick={logout}
        disabled={busy}
        className="border-white/15 bg-white/[0.04] hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
      >
        <LogOut className="mr-2 size-4" aria-hidden="true" />
        Déconnexion
      </Button>
    </div>
  )
}
