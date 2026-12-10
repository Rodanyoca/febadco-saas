"use client"
import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog"
import { formatCompactDateInput, formatDateForDisplay } from "@/lib/compact-date"
import { athleteEditableFields, athleteEditSections, athleteFieldLabels, athleteFieldLimits, type AthleteField, type AthleteValues, type AthleteEditorData } from "@/lib/febadco/athlete-edit-fields"

export type AthleteSaveResult = {
  id: string
  revision: string
  values: AthleteValues
  warning?: string
}

function displayValues(data: AthleteEditorData): AthleteValues {
  return Object.fromEntries(data.fields.map(field => [field, field === "date_naissance" || field === "date_affiliation" ? formatDateForDisplay(data.values[field] || "") : data.values[field] || ""]))
}

export function FebadcoAthleteEditor({ id, initialData, onClose, onRestoreFocus, onSaved }: {
  id: string
  initialData?: AthleteEditorData
  onClose: () => void
  onRestoreFocus: () => void
  onSaved: (result: AthleteSaveResult) => void
}) {
  const [data, setData] = useState<AthleteEditorData | null>(initialData || null)
  const [values, setValues] = useState<AthleteValues>(() => initialData ? displayValues(initialData) : {})
  const [initial, setInitial] = useState<AthleteValues>(() => initialData ? displayValues(initialData) : {})
  const [loading, setLoading] = useState(!initialData)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [fields, setFields] = useState<Partial<Record<AthleteField, string>>>({})
  const [reload, setReload] = useState(() => (initialData ? 0 : 1))
  const [stale, setStale] = useState(false)
  const [confirm, setConfirm] = useState<"close" | "reload" | null>(null)
  const submitLocked = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const confirmationTrigger = useRef<HTMLElement | null>(null)
  const dirty = !!data && data.fields.some(field => values[field] !== initial[field])

  useEffect(() => {
    if (reload === 0) return
    let active = true
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 30000)
    setLoading(true); setData(null); setValues({}); setInitial({}); setError(""); setFields({}); setStale(false)
    void fetch(`/api/febadco/actors/athletes/${encodeURIComponent(id)}/edit`, { cache: "no-store", credentials: "same-origin", signal: controller.signal }).then(async response => {
      const json = await response.json()
      if (!response.ok) throw new Error(typeof json.error === "string" ? json.error : "Chargement du formulaire impossible.")
      const editor = json.editor as AthleteEditorData | undefined
      if (!editor || editor.id !== id || typeof editor.revision !== "string" || !Array.isArray(editor.fields) || !editor.fields.every(field => athleteEditableFields.includes(field)) || !editor.values || !editor.options || ![editor.options.sexes, editor.options.statuses, editor.options.leagues].every(Array.isArray)) throw new Error("Réponse du formulaire invalide.")
      if (active) { const displayed = displayValues(editor); setData(editor); setValues(displayed); setInitial(displayed); requestAnimationFrame(() => nameInput.current?.focus()) }
    }).catch(cause => { if (active) setError(cause instanceof Error && cause.name !== "AbortError" ? cause.message : "Chargement trop long. Réessayez.") }).finally(() => { clearTimeout(timer); if (active) setLoading(false) })
    return () => { active = false; clearTimeout(timer); controller.abort() }
  }, [id, reload])

  const ask = (action: "close" | "reload") => { confirmationTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setConfirm(action) }
  const close = () => { if (submitLocked.current) return; if (dirty) ask("close"); else onClose() }
  const refresh = () => { if (submitLocked.current) return; if (dirty) ask("reload"); else setReload(value => value + 1) }
  const change = (field: AthleteField, value: string) => {
    setValues(current => ({ ...current, [field]: field === "date_naissance" || field === "date_affiliation" ? formatCompactDateInput(value) : value }))
    setFields(current => ({ ...current, [field]: undefined })); if (!stale) setError("")
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!data || !dirty || stale || submitLocked.current) return
    submitLocked.current = true; setSaving(true); setError(""); setFields({})
    try {
      const changes = Object.fromEntries(data.fields.filter(field => values[field] !== initial[field]).map(field => [field, values[field] || ""]))
      const response = await fetch(`/api/febadco/actors/athletes/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", signal: AbortSignal.timeout(30000), body: JSON.stringify({ revision: data.revision, values: changes }) })
      const json = await response.json().catch(() => null)
      if (!response.ok || json?.ok !== true) {
        setError(typeof json?.error === "string" ? json.error : "Enregistrement non confirmé. Rechargez la fiche pour vérifier son état.")
        if (json?.fields && typeof json.fields === "object") setFields(Object.fromEntries(Object.entries(json.fields).filter(([key, value]) => athleteEditableFields.includes(key as AthleteField) && typeof value === "string")))
        setStale(response.status === 409)
        return
      }
      const nextRevision = typeof json.revision === "string" ? json.revision : data.revision
      const nextValues = json.values && typeof json.values === "object" ? (json.values as AthleteValues) : data.values
      const nextData: AthleteEditorData = { ...data, revision: nextRevision, values: nextValues }
      const displayed = displayValues(nextData)
      setData(nextData)
      setValues(displayed)
      setInitial(displayed)
      onSaved({ id, revision: nextRevision, values: nextValues, warning: typeof json.warning === "string" ? json.warning : undefined })
    } catch { setError("Enregistrement non confirmé. Rechargez la fiche pour vérifier son état avant de réessayer.") }
    finally { submitLocked.current = false; setSaving(false) }
  }

  function input(field: AthleteField) {
    const fieldId = `athlete-edit-${field}`, issue = fields[field], source = field === "id_sexe" ? "sexes" : field === "statut" ? "statuses" : field === "id_ligue" ? "leagues" : null
    const unavailable = source === "leagues" ? !data?.leaguesReady : !!source && !data?.referencesReady
    const options = source ? data?.options[source] || [] : []
    return <div key={field} className={`min-w-0 space-y-2 ${["nom_complet", "adresse", "observations"].includes(field) ? "sm:col-span-2" : ""}`}><Label htmlFor={fieldId}>{athleteFieldLabels[field]}</Label>
      {source ? <Select value={values[field] || "__empty"} onValueChange={value => change(field, value === "__empty" ? "" : value)} disabled={saving || unavailable}><SelectTrigger id={fieldId} className="w-full" aria-invalid={!!issue} aria-describedby={issue ? `${fieldId}-error` : undefined}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__empty">{field === "id_ligue" ? "Non renseignée" : "Sélectionner"}</SelectItem>{values[field] && !options.some(option => option.value === values[field]) && <SelectItem value={values[field]!}>Non référencé ({values[field]})</SelectItem>}{options.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select>
        : field === "adresse" || field === "observations" ? <Textarea id={fieldId} value={values[field] || ""} onChange={event => change(field, event.target.value)} maxLength={athleteFieldLimits[field]} disabled={saving} aria-invalid={!!issue} aria-describedby={issue ? `${fieldId}-error` : undefined} />
          : <Input ref={field === "nom_complet" ? nameInput : undefined} id={fieldId} value={values[field] || ""} onChange={event => change(field, event.target.value)} maxLength={athleteFieldLimits[field]} required={field === "nom_complet"} type={field === "email" ? "email" : "text"} inputMode={field === "date_naissance" || field === "date_affiliation" ? "numeric" : field === "telephone" ? "tel" : undefined} placeholder={field === "date_naissance" || field === "date_affiliation" ? "JJ/MM/AAAA" : undefined} disabled={saving} aria-invalid={!!issue} aria-describedby={issue ? `${fieldId}-error` : undefined} />}
      {issue && <p id={`${fieldId}-error`} role="alert" className="text-sm text-destructive">{issue}</p>}
    </div>
  }

  return <><Sheet open onOpenChange={open => { if (!open) close() }}><SheetContent className="w-full overflow-y-auto sm:max-w-2xl" onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus() }} onEscapeKeyDown={event => { if (saving || confirm) event.preventDefault() }} onPointerDownOutside={event => { if (saving || confirm) event.preventDefault() }}>
    <SheetHeader><SheetTitle>Modifier l’athlète</SheetTitle><SheetDescription>Mettez à jour les informations de cet athlète.</SheetDescription></SheetHeader>
    <form onSubmit={submit} className="space-y-6 px-4 pb-6" aria-busy={loading || saving}>
      {loading && <p role="status" className="text-sm text-muted-foreground">Chargement du formulaire...</p>}
      {error && <div role="alert" className="space-y-3 rounded-lg border border-destructive/40 p-3 text-sm"><p>{error}</p>{!saving && <Button type="button" variant="outline" onClick={refresh}>{data ? "Recharger les données" : "Réessayer"}</Button>}</div>}
      {data && <>{(!data.referencesReady || !data.leaguesReady) && <p role="status" className="rounded-lg border p-3 text-sm">Certaines listes de référence sont indisponibles. Les champs concernés restent inchangés ; les autres informations peuvent être modifiées.</p>}
        {athleteEditSections.filter(section => section.fields.some(field => data.fields.includes(field)) || section.title === "Affiliation et rattachement").map(section => <fieldset key={section.title} className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"><legend className="px-2 text-sm font-semibold">{section.title}</legend>{section.title === "Affiliation et rattachement" && <><div className="space-y-2"><Label htmlFor="athlete-edit-license">Licence fédérale</Label><Input id="athlete-edit-license" value={id} readOnly className="font-mono" /></div></>}{section.fields.filter(field => data.fields.includes(field)).map(input)}</fieldset>)}
      </>}
      <SheetFooter><Button type="button" variant="outline" onClick={close} disabled={saving}>Annuler</Button><Button type="submit" disabled={loading || saving || !data || !dirty || stale}>{saving ? "Enregistrement..." : "Enregistrer"}</Button></SheetFooter>
    </form>
  </SheetContent></Sheet><AlertDialog open={!!confirm} onOpenChange={open => { if (!open) setConfirm(null) }}><AlertDialogContent onCloseAutoFocus={event => { event.preventDefault(); if (confirmationTrigger.current?.isConnected) confirmationTrigger.current.focus() }}><AlertDialogHeader><AlertDialogTitle>Abandonner les modifications ?</AlertDialogTitle><AlertDialogDescription>Les modifications non enregistrées seront perdues.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Continuer la modification</AlertDialogCancel><AlertDialogAction onClick={() => { const action = confirm; setConfirm(null); if (action === "reload") setReload(value => value + 1); else onClose() }}>Abandonner</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
