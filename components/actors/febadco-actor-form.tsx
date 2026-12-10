"use client"

import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { formatDateForDisplay } from "@/lib/compact-date"
import { actorKinds, type Actor, type ActorKind } from "@/lib/febadco/actors-domain"
import type { ActorContactState } from "./febadco-actor-detail"
import { FebadcoAthleteEditor, type AthleteSaveResult } from "./febadco-athlete-editor"

import type { AthleteEditorData } from "@/lib/febadco/athlete-edit-fields"

export function FebadcoActorForm({ kind, actor, contact, onClose, onRestoreFocus, canEdit = false, onSaved, editorData }: { kind: ActorKind; actor?: Actor; contact: ActorContactState; onClose: () => void; onRestoreFocus: () => void; canEdit?: boolean; editorData?: AthleteEditorData; onSaved?: (result: AthleteSaveResult) => void }) {
  if (kind === "athletes" && actor && canEdit) return <FebadcoAthleteEditor key={`${actor.id}:${editorData?.revision || ""}`} id={actor.id} initialData={editorData} onClose={onClose} onRestoreFocus={onRestoreFocus} onSaved={onSaved || (() => onClose())} />
  const config = actorKinds[kind]
  const values = contact.id === actor?.id ? contact.data : null
  const sections = [
    { title: "Identification", fields: [["Nom complet", actor?.name], ["Sexe", actor?.sex], ["Date de naissance", formatDateForDisplay(actor?.birth || "")], ["Lieu de naissance", values?.lieu_naissance], ["Nationalité", actor?.nationality], ["Statut", actor?.status], ...(config.field ? [[config.qualificationLabel, actor?.qualification]] : [])] },
    { title: "Coordonnées", fields: [["Téléphone", values?.telephone], ["E-mail", values?.email], ["Adresse", values?.adresse]] },
    { title: "Affiliation et rattachement", fields: [["Ligue de rattachement", actor?.leagueName || (actor?.leagueId ? `Ligue non résolue (${actor.leagueId})` : "")], ["Licence fédérale", actor?.id], ["Date d’affiliation", formatDateForDisplay(actor?.affiliation || "")], ["ID BWF", actor?.bwf]] },
    { title: "Complément", fields: [["Observations", values?.observations]] },
  ]
  return <Sheet open onOpenChange={open => { if (!open) onClose() }}><SheetContent onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus() }} className="w-full overflow-y-auto sm:max-w-2xl"><SheetHeader><SheetTitle>{actor ? "Formulaire de modification" : "Formulaire de création"} — {config.title}</SheetTitle><SheetDescription>Aperçu en lecture seule. L’enregistrement sera disponible après validation des droits et des services FEBADCO.</SheetDescription></SheetHeader>
    <div className="space-y-6 px-4 pb-6">
      {actor && (contact.id !== actor.id || !contact.data) && <p role={contact.id === actor.id && contact.error ? "alert" : "status"} className="text-sm text-muted-foreground">{contact.id === actor.id && contact.error || "Chargement des coordonnées..."}</p>}
      {sections.map((section, sectionIndex) => <fieldset key={section.title} className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"><legend className="px-2 text-sm font-semibold">{section.title}</legend>{section.fields.map(([label, value], index) => { const id = `actor-preview-${sectionIndex}-${index}`; return <div key={label} className={`min-w-0 space-y-2 ${["Nom complet", "Adresse", "Observations"].includes(label || "") ? "sm:col-span-2" : ""}`}><Label htmlFor={id}>{label}</Label>{label === "Observations" ? <Textarea id={id} value={value || ""} readOnly placeholder="Non renseigné" /> : <Input id={id} value={value || ""} readOnly placeholder="Non renseigné" />}</div> })}</fieldset>)}
      <SheetFooter><Button variant="outline" onClick={onClose}>Annuler</Button><Button disabled>Enregistrer</Button></SheetFooter>
    </div>
  </SheetContent></Sheet>
}
