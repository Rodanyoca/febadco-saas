"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { CompactDateInput } from "@/components/ui/compact-date-input"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { formatDateForDisplay } from "@/lib/compact-date"
import { territoryKinds, territoryWriteError, validateTerritoryInput, type TerritoryKind, type TerritoryData, type TerritoryRecord } from "@/lib/febadco/territory-domain"

export const fieldLabels: Record<string, string> = {
  id_ligue: "Identifiant de ligue", id_entente: "Identifiant d’entente", id_club: "Identifiant de club",
  nom_ligue: "Nom de la ligue", nom_entente: "Nom de l’entente", nom_club: "Nom du club",
  pseudo_ligue: "Sigle", pseudo_entente: "Sigle", email_ligue: "E-mail", email_entente: "E-mail",
  id_province: "Code province", id_ville: "Code ville", code_entente: "Code de l’entente",
  id_categorie: "Code catégorie", id_sexe: "Code sexe", date_affiliation: "Date d’affiliation",
  statut: "Statut", observations: "Observations",
}

export function TerritoryForm({ kind, data, record, onClose }: { kind: TerritoryKind; data: TerritoryData; record?: TerritoryRecord; onClose: () => void }) {
  const config = territoryKinds[kind]
  const [form, setForm] = useState<Record<string, string>>(() => ({ [config.id]: "", [config.name]: "", statut: "ACTIF", ...record?.fields, date_affiliation: formatDateForDisplay(record?.fields.date_affiliation || "") }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [parentQuery, setParentQuery] = useState("")
  const parentKey = kind === "clubs" ? "id_entente" : "id_ligue"
  const parents = data.records[kind === "clubs" ? "ententes" : "ligues"]
  const parent = parents.find(row => row.id === form[parentKey])
  const set = (key: string, value: string) => setForm(current => ({ ...current, [key]: value, ...(kind === "clubs" && key === parentKey ? { id_ligue: parents.find(row => row.id === value)?.parentId || "" } : {}) }))
  const check = () => {
    const next = validateTerritoryInput(kind, form, data, record)
    setErrors(next)
  }
  const field = (key: string) => <div key={key} className="space-y-2"><Label htmlFor={`territory-${key}`}>{fieldLabels[key] || key}{key === config.name ? " *" : ""}</Label>{key === "observations" ? <Textarea id={`territory-${key}`} value={form[key] || ""} onChange={event => set(key, event.target.value)} /> : key === "date_affiliation" ? <CompactDateInput id={`territory-${key}`} optional value={form[key] || ""} onValueChange={value => set(key, value)} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `error-${key}` : undefined} /> : key === "statut" ? <select id={`territory-${key}`} className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={form[key]} onChange={event => set(key, event.target.value)}><option value="ACTIF">Actif</option><option value="INACTIF">Inactif</option>{form[key] && !["ACTIF", "INACTIF"].includes(form[key]) && <option>{form[key]}</option>}</select> : <Input id={`territory-${key}`} value={form[key] || ""} onChange={event => set(key, event.target.value)} readOnly={key === config.id || !!record && key === "code_entente"} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `error-${key}` : undefined} />}{errors[key] && <p id={`error-${key}`} className="text-sm text-destructive" role="alert">{errors[key]}</p>}</div>
  return <Sheet open onOpenChange={open => { if (!open) onClose() }}><SheetContent className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader><SheetTitle>Formulaire de {record ? "modification" : "création"} — {config.singular}</SheetTitle><SheetDescription>Aperçu en lecture seule : aucune saisie n’est enregistrée.</SheetDescription></SheetHeader><form noValidate className="space-y-6 px-4 pb-4" onSubmit={event => { event.preventDefault(); check() }}>
    <p role="status" className="rounded-lg border p-3 text-sm">{territoryWriteError}</p>
    <section className="space-y-4"><h2 className="font-semibold">Identification</h2>{record ? field(config.id) : <p className="text-sm text-muted-foreground">Attribution de l’identifiant indisponible : règle FEBADCO à confirmer. Aucun numéro proposé automatiquement.</p>}{field(config.name)}{config.fields.filter(key => key.startsWith("pseudo_") || key === "code_entente").map(field)}</section>
    {kind !== "ligues" && <section className="space-y-3"><h2 className="font-semibold">Rattachement territorial</h2><Label htmlFor="parent-search">Rechercher {kind === "clubs" ? "une entente" : "une ligue"}</Label><Input id="parent-search" value={parentQuery} onChange={event => setParentQuery(event.target.value)} disabled={!!record} /><Label htmlFor="territory-parent">{kind === "clubs" ? "Entente" : "Ligue"} *</Label><select id="territory-parent" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form[parentKey] || ""} disabled={!!record} onChange={event => set(parentKey, event.target.value)} aria-invalid={!!errors[parentKey]} aria-describedby={errors[parentKey] ? "parent-error" : undefined}><option value="">Sélectionner</option>{parents.filter(row => row.id === form[parentKey] || `${row.name} ${row.id}`.toLocaleLowerCase("fr").includes(parentQuery.toLocaleLowerCase("fr"))).map(row => <option key={row.id} value={row.id}>{row.name || "Nom non renseigné"} ({row.id})</option>)}{form[parentKey] && !parent && <option value={form[parentKey]}>Référence introuvable ({form[parentKey]})</option>}</select>{errors[parentKey] && <p id="parent-error" role="alert" className="text-sm text-destructive">{errors[parentKey]}</p>}{record && <p className="text-sm text-muted-foreground">Parent immuable : aucun changement de rattachement ni renumérotation automatique.</p>}{kind === "clubs" && <p className="text-sm">Ligue : {parent?.leagueName || "Non déterminée"}</p>}</section>}
    <section className="space-y-4"><h2 className="font-semibold">Informations complémentaires</h2>{config.fields.filter(key => !key.startsWith("pseudo_") && !["code_entente", "id_ligue", "id_entente", "observations", "statut"].includes(key)).map(field)}{field("statut")}{field("observations")}</section>
    <SheetFooter className="px-0"><Button type="button" variant="outline" onClick={onClose}>Annuler</Button><Button type="submit" variant="outline">Vérifier la saisie</Button><Button type="button" disabled title="Écritures verrouillées">Enregistrer</Button></SheetFooter>
  </form></SheetContent></Sheet>
}
