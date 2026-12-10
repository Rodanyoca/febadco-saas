"use client"
import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
export function PasswordForm({ activation }: { activation: boolean }) {
  const [current, setCurrent] = useState(""), [password, setPassword] = useState(""), [confirm, setConfirm] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("")
  const locked = useRef(false)
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (locked.current) return
    if (password !== confirm) { setError("Les deux nouveaux mots de passe ne correspondent pas."); return }
    locked.current = true; setBusy(true); setError("")
    let departing = false
    try {
      const response = await fetch(`/api/auth/${activation ? "activate" : "change-password"}`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", signal: AbortSignal.timeout(30000), body: JSON.stringify({ currentPassword: current, newPassword: password, confirmPassword: confirm }) })
      const data = await response.json()
      if (!response.ok || data.ok !== true) { setError(typeof data.error === "string" ? data.error : "Enregistrement indisponible. Réessayez."); return }
      departing = true
      window.location.replace("/")
    } catch { setError("Enregistrement indisponible. Réessayez.") }
    finally { if (!departing) { locked.current = false; setBusy(false) } }
  }
  return <form onSubmit={submit} className="max-w-lg space-y-5" aria-busy={busy}><p className="text-sm text-muted-foreground">{activation ? "Choisissez votre mot de passe personnel pour activer votre accès." : "Modifiez le mot de passe de votre compte."} Utilisez de 12 à 128 caractères.</p>{[
    { id: "current-password", label: activation ? "Mot de passe temporaire" : "Mot de passe actuel", value: current, set: setCurrent, complete: "current-password", minimum: 1, maximum: 256 },
    { id: "new-password", label: "Nouveau mot de passe", value: password, set: setPassword, complete: "new-password", minimum: 12, maximum: 128 },
    { id: "confirm-password", label: "Confirmer le nouveau mot de passe", value: confirm, set: setConfirm, complete: "new-password", minimum: 12, maximum: 128 },
  ].map(field => <div key={field.id} className="space-y-2"><Label htmlFor={field.id}>{field.label}</Label><Input id={field.id} type="password" autoComplete={field.complete} required minLength={field.minimum} maxLength={field.maximum} value={field.value} onChange={event => { field.set(event.target.value); setError("") }} disabled={busy} aria-describedby={error ? "password-error" : undefined} /></div>)}{error && <p id="password-error" role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={busy}>{busy ? "Enregistrement..." : activation ? "Activer mon compte" : "Enregistrer mon mot de passe"}</Button></form>
}
