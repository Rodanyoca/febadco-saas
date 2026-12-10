"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Eye, Network, MapPin, Building2, Plus, Pencil, Shield } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DataTable, type Column, type Filter } from "@/components/dashboard/data-table"
import { Header } from "@/components/dashboard/header"
import { DashboardRefreshButton } from "@/components/dashboard/dashboard-refresh-button"
import { StatCard } from "@/components/dashboard/stat-card"
import { DetailCard } from "@/components/dashboard/detail-card"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateForDisplay } from "@/lib/compact-date"
import { compareLabels } from "@/lib/sort-utils"
import { territoryKinds, type TerritoryKind, type TerritoryData, type TerritoryRecord } from "@/lib/febadco/territory-domain"
import { TerritoryForm, fieldLabels } from "./territory-form"

export function TerritoryClient({ kind, data, initialId }: { kind: TerritoryKind; data: TerritoryData; initialId?: string }) {
  const config = territoryKinds[kind]
  const [selectedId, setSelectedId] = useState(initialId || "")
  const [editor, setEditor] = useState<{ record?: TerritoryRecord } | null>(null)
  const selected = selectedId ? data.records[kind].find(row => row.id === selectedId) : undefined
  useEffect(() => {
    const listener = (event: Event) => { if ((event as CustomEvent<string>).detail === `/${kind}`) setSelectedId("") }
    window.addEventListener("feaco:navigate", listener)
    return () => window.removeEventListener("feaco:navigate", listener)
  }, [kind])
  const rows = useMemo(() => data.records[kind].map(row => ({ ...row, provinceName: row.provinceName || "Nom de province indisponible" })).sort((a, b) => compareLabels(a.name, b.name)), [data, kind])
  const columns: Column<TerritoryRecord>[] = [
    { key: "id", header: "ID", className: "font-mono text-sm" }, { key: "name", header: config.singular === "club" ? "Club" : kind === "ligues" ? "Ligue" : "Entente", className: "font-medium" },
    ...(kind === "ligues" ? [{ key: "provinceName", header: "Province" }] : []),
    ...(kind === "ententes" ? [{ key: "shortName", header: "Pseudo" }] : []),
    ...(kind !== "ligues" ? [{ key: "parentName", header: kind === "clubs" ? "Entente" : "Ligue" }] : []),
    ...(kind === "clubs" ? [{ key: "leagueName", header: "Ligue" }] : []),
    { key: "status", header: "Statut", render: row => <StatusBadge status={row.status} /> },
  ]
  const filter = (key: "status" | "parentName" | "leagueName" | "provinceName", label: string): Filter => ({ key, label, options: [...new Set(rows.map(row => row[key]).filter(Boolean))].sort(compareLabels).map(value => ({ value, label: value })) })
  const filters = [...(kind === "ligues" ? [filter("provinceName", "Province")] : []), filter("status", "Statut"), ...(kind !== "ligues" ? [filter("parentName", kind === "clubs" ? "Entente" : "Ligue")] : []), ...(kind === "clubs" ? [filter("leagueName", "Ligue")] : [])]
  const actions = (row: TerritoryRecord) => <><Button variant="ghost" size="icon" onClick={() => setSelectedId(row.id)} aria-label={`Voir ${row.name || row.id}`} title="Voir"><Eye className="size-4" /></Button><Button variant="ghost" size="icon" onClick={() => setEditor({ record: row })} aria-label={`Consulter le formulaire de modification de ${row.name || row.id}`} title="Formulaire de modification — lecture seule"><Pencil className="size-4" /></Button></>
  const childKind = kind === "ligues" ? "ententes" : "clubs"
  const children = selected && kind !== "clubs" ? data.records[childKind].filter(row => row.parentId === selected.id) : []
  const childIds = new Set(children.map(entente => entente.id))
  const linkedClubs = selected && kind === "ligues" ? data.records.clubs.filter(row => childIds.has(row.parentId)) : []
  const relatedColumns: Column<TerritoryRecord>[] = [
    { key: "id", header: "ID", className: "font-mono text-sm" },
    { key: "name", header: "Nom", className: "font-medium" },
    { key: "parentName", header: "Rattachement" },
    { key: "status", header: "Statut", render: row => <StatusBadge status={row.status} /> },
  ]
  const relatedTable = (items: TerritoryRecord[], target: TerritoryKind) => <DataTable data={items} columns={relatedColumns} idKey="id" searchPlaceholder={`Rechercher ${target === "clubs" ? "un club" : "une entente"}...`} renderActions={row => <Button variant="ghost" size="icon" asChild><Link href={`/${target}/${encodeURIComponent(row.id)}`} aria-label={`Voir ${row.name || row.id}`}><Eye className="size-4" /></Link></Button>} />
  const responsibleCard = selected && <DetailCard title="Responsables" icon={Shield} iconClassName="text-brand-gold" fields={data.responsibleSource !== "ready" ? [{ label: "Disponibilité", value: "Lecture des responsables indisponible. Vérifiez la feuille RESPONSABLES du classeur territorial FEBADCO." }] : selected.responsiblePeople?.length ? selected.responsiblePeople.flatMap(person => [{ label: person.role, value: person.name }, { label: "Téléphone", value: person.phone || "Non renseigné" }, { label: "E-mail", value: person.email || "Non renseigné" }]) : [{ label: "Désignations", value: "Aucun responsable désigné" }]} />
  const back = () => setSelectedId("")
  return <><Header title={selected ? `Fiche ${kind === "ligues" ? "Ligue" : kind === "ententes" ? "Entente" : "Club"} : ${selected.name || selected.id}` : config.title} subtitle={selected ? (kind === "ligues" ? `Province : ${selected.provinceName || "Nom indisponible"}` : selected.parentName) : `Liste et consultation des ${config.title.toLowerCase()} FEBADCO`} /><main className="min-w-0 space-y-5 p-4 sm:p-6">
    {data.anomalies > 0 && <p role="alert" className="rounded-lg border p-3 text-sm">{data.anomalies} ligne(s) invalide(s) ou ambiguë(s) exclue(s). Vérifiez les sources ; aucune correction automatique.</p>}
    {kind === "ligues" && data.provinceSource !== "ready" && <p role="status" className="rounded-lg border p-3 text-sm">Noms des provinces indisponibles : vérifiez la feuille PROVINCES du classeur territorial FEBADCO, puis utilisez Actualiser.</p>}
    {selectedId && !selected && <div role="alert" className="rounded-lg border p-4">Structure introuvable ou identifiant ambigu. <Button variant="outline" onClick={back}>Retour à la liste</Button></div>}
    <div hidden={!!selectedId} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Registre territorial · Lecture seule</p><div className="flex flex-wrap gap-2"><DashboardRefreshButton /><Button className="bg-brand-gold text-[#071827] hover:bg-brand-gold/90" onClick={() => setEditor({})}><Plus className="size-4" />Consulter le formulaire de création</Button></div></div>
      {!rows.length && <p role="status">Aucune structure enregistrée dans cette catégorie.</p>}
      <DataTable data={rows} columns={columns} filters={filters} idKey="id" searchPlaceholder={`Rechercher ${config.singular}…`} renderActions={actions} renderMobileCard={row => <article className="min-w-0 rounded-xl border bg-card p-4"><div className="flex items-start justify-between gap-3"><p className="break-words font-semibold">{row.name || "Nom non renseigné"}</p><StatusBadge status={row.status} /></div><p className="mt-2 break-all font-mono text-xs text-muted-foreground">{row.id}</p>{kind === "ligues" && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0 text-primary" />Province : {row.provinceName}</p>}{kind !== "ligues" && <p className="mt-3 break-words text-sm">{row.parentName}</p>}{kind === "clubs" && <p className="mt-1 break-words text-sm">{row.leagueName}</p>}<div className="mt-3 flex justify-end">{actions(row)}</div></article>} />
    </div>
    {selected && <div className="space-y-6">
      <div className="flex flex-wrap justify-between gap-3"><Button variant="outline" onClick={back}><ArrowLeft className="size-4" />Retour à la liste</Button><Button className="bg-brand-gold text-[#071827] hover:bg-brand-gold/90" onClick={() => setEditor({ record: selected })}><Pencil className="size-4" />Consulter le formulaire de modification</Button></div>

      {selected.issues.map(issue => <p key={issue} role="alert" className="rounded-lg border p-3 text-sm">{issue}</p>)}
      <div className="grid gap-6 lg:grid-cols-2"><DetailCard title="Informations générales" icon={MapPin} iconClassName="text-brand-gold" fields={[{ label: `ID ${config.singular === "ligue" ? "Ligue" : config.singular === "entente" ? "Entente" : "Club"}`, value: selected.id }, { label: "Statut", value: selected.status || "Non renseigné" }, ...(kind === "ligues" ? [{ label: "Province", value: selected.provinceName || "Nom de province indisponible" }] : []), { label: "Nom", value: selected.name || "Non renseigné" }, ...(kind !== "clubs" ? [{ label: "Sigle", value: selected.shortName || "Non renseigné" }, { label: "E-mail", value: selected.email || "Non renseigné" }] : []), ...config.fields.filter(key => !key.startsWith("pseudo_") && !key.startsWith("email_") && !["id_ligue", "id_entente", "statut", "observations"].includes(key)).map(key => ({ label: fieldLabels[key] || key, value: key === "date_affiliation" ? formatDateForDisplay(selected.fields[key]) || "Non renseignée" : selected.fields[key] || "Non renseigné" }))]} />{kind !== "ligues" && <DetailCard title="Rattachement territorial" icon={Network} fields={[{ label: kind === "clubs" ? "Entente" : "Ligue", value: selected.parentName }, ...(kind === "clubs" ? [{ label: "Ligue", value: selected.leagueName }] : [])]} />}{responsibleCard}</div>
      <DetailCard title="Observations" fields={[{ label: "Observations", value: selected.fields.observations || "Non renseignées" }]} />
      {kind !== "clubs" && <>
        <div className="grid gap-4 sm:grid-cols-2"><StatCard title={kind === "ligues" ? "Ententes liées" : "Clubs liés"} value={children.length} icon={kind === "ligues" ? Network : Building2} />{kind === "ligues" && <StatCard title="Clubs liés" value={linkedClubs.length} icon={Building2} />}</div>
        <Card><CardHeader><CardTitle>{kind === "ligues" ? "Ententes liées" : "Clubs liés"}</CardTitle></CardHeader><CardContent>{relatedTable(children, childKind)}</CardContent></Card>
        {kind === "ligues" && <Card><CardHeader><CardTitle>Clubs liés</CardTitle></CardHeader><CardContent>{relatedTable(linkedClubs, "clubs")}</CardContent></Card>}
      </>}
    </div>}
    {editor && <TerritoryForm key={`${kind}-${editor.record?.id || "new"}`} kind={kind} data={data} record={editor.record} onClose={() => setEditor(null)} />}
  </main></>
}
