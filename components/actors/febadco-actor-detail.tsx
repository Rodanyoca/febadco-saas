"use client"

import { ArrowLeft, Pencil } from "lucide-react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DetailCard } from "@/components/dashboard/detail-card"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { formatDateForDisplay } from "@/lib/compact-date"
import { calculateAge } from "@/lib/date-utils"
import { actorKinds, type Actor, type ActorKind } from "@/lib/febadco/actors-domain"

export type ActorContactState = { id: string; data: Record<string, string> | null; error: string }

function Fields({ fields }: { fields: Array<[string, string | undefined]> }) {
  return <dl className="grid gap-x-6 gap-y-2 md:grid-cols-2">
    {fields.map(([label, value]) => <div key={label} className="grid min-w-0 grid-cols-[8rem_minmax(0,1fr)] items-baseline gap-3 border-b border-border/40 py-2 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className={`min-w-0 break-words font-medium ${label === "Licence fédérale" || label === "ID BWF" ? "font-mono" : ""}`}>{value || "Non renseigné"}</dd></div>)}
  </dl>
}

export function FebadcoActorDetail({ kind, actor, contact, onBack, onEdit, onRetry, canEdit = false }: {
  kind: ActorKind; actor: Actor; contact: ActorContactState; onBack: () => void; onEdit: () => void; onRetry: () => void; canEdit?: boolean
}) {
  const config = actorKinds[kind]
  const age = calculateAge(actor.birth)
  const ready = contact.id === actor.id
  const values = ready ? contact.data : null
  const date = (value: string) => formatDateForDisplay(value) || "Non renseignée"
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" onClick={onBack}><ArrowLeft className="size-4" />Retour à la liste</Button>
      <Button className="bg-brand-gold text-[#071827] hover:bg-brand-gold/90" onClick={onEdit}><Pencil className="size-4" />{canEdit ? "Modifier l’athlète" : "Consulter le formulaire de modification"}</Button>
    </div>
    <Card role="region" aria-label="Rattachement fédéral" className="border-border/70"><CardContent className="p-4">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3"><Image src="/Image%201.png" alt="Logo FEBADCO" width={48} height={48} unoptimized className="size-12 shrink-0 rounded-full bg-white object-contain p-1" /><div className="min-w-0 space-y-2"><h2 className="break-words text-xl font-bold uppercase">{actor.name || "Nom non renseigné"}</h2><StatusBadge status={actor.status} /></div></div>
        <dl className={`grid gap-4 sm:grid-cols-2 ${kind === "athletes" ? "xl:grid-cols-5 lg:w-[70%]" : "xl:grid-cols-4 lg:w-[65%]"}`}>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Date d’affiliation</dt><dd className="mt-1 text-sm font-medium">{date(actor.affiliation)}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Ligue de rattachement</dt><dd className="mt-1 break-words text-sm font-medium">{actor.leagueName || (actor.leagueId ? `Ligue non résolue (${actor.leagueId})` : "Non renseignée")}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Licence fédérale</dt><dd className="mt-1 break-all font-mono text-sm font-medium">{actor.id}</dd></div>
          {kind === "athletes" && <div className="min-w-0"><dt className="text-xs text-muted-foreground">ID national</dt><dd className="mt-1 break-all font-mono text-sm font-medium">{actor.nationalId || "Non renseigné"}</dd></div>}
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">ID BWF</dt><dd className="mt-1 break-all font-mono text-sm font-medium">{actor.bwf || "Non renseigné"}</dd></div>
        </dl>
      </div>
    </CardContent></Card>
    <section className="space-y-3" aria-label="Informations générales"><h2 className="font-semibold">Informations générales</h2><Fields fields={[
      ["Sexe", actor.sex], ["Date de naissance", date(actor.birth)],
      ["Lieu de naissance", !ready || !values ? "Indisponible pendant la lecture des coordonnées" : values.lieu_naissance],
      ["Nationalité", actor.nationality], ["Âge", age === null ? "Non renseigné" : `${age} ans`],
      ...(config.field ? [[config.qualificationLabel, actor.qualification] as [string, string]] : []),
    ]} /></section>
    <section className="space-y-2" aria-label="Coordonnées"><h2 className="text-sm font-semibold">Coordonnées</h2>
      {!ready || !values && !contact.error ? <p role="status" className="text-sm text-muted-foreground">Chargement des coordonnées...</p> : contact.error ? <div role="alert"><p className="text-sm">{contact.error}</p><Button variant="outline" className="mt-3" onClick={onRetry}>Réessayer</Button></div> : <Fields fields={[["Téléphone", values?.telephone], ["E-mail", values?.email], ["Adresse", values?.adresse]]} />}
    </section>
    <DetailCard title="Observations" fields={[{ label: "Observations", value: !ready || !values ? "Indisponibles pendant la lecture des coordonnées" : values.observations }]} />
  </div>
}
