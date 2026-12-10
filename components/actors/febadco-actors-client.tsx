"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react"
import { ActorTable } from "./actor-table"
import { FebadcoActorDetail, type ActorContactState } from "./febadco-actor-detail"
import { FebadcoActorForm } from "./febadco-actor-form"
import type { AthleteSaveResult } from "./febadco-athlete-editor"
import { Header } from "@/components/dashboard/header"
import { DashboardRefreshButton } from "@/components/dashboard/dashboard-refresh-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { indexActorList, orderActorList, filterActorList } from "@/lib/febadco/actor-list"
import { actorKinds, type Actor, type ActorKind } from "@/lib/febadco/actors-domain"
import { useRouter } from "next/navigation"
import { useSessionUser } from "@/components/auth/session-context"
import { toast } from "sonner"
import { selectAthleteEditor, type AthleteEditorCollection, type AthleteOption, type AthleteValues } from "@/lib/febadco/athlete-edit-fields"

const singular = { athletes: "athlète", coachs: "entraîneur", arbitres: "arbitre", officiels: "officiel", medecins: "médecin", "autres-acteurs": "autre acteur" }

function optionLabel(options: readonly AthleteOption[] | undefined, value: string | undefined, fallback: string) {
  if (value === undefined) return fallback
  if (!value) return ""
  return options?.find(option => option.value === value)?.label || `Non référencé (${value})`
}

function contactFromEditorValues(values: AthleteValues): Record<string, string> {
  return {
    lieu_naissance: values.lieu_naissance || "",
    telephone: values.telephone || "",
    email: values.email || "",
    adresse: values.adresse || "",
    observations: values.observations || "",
  }
}

export function FebadcoActorsClient({
  kind,
  actors,
  anomalies = 0,
  athleteEditors,
  preloadedContacts,
}: {
  kind: ActorKind
  actors: Actor[]
  anomalies?: number
  athleteEditors?: AthleteEditorCollection
  preloadedContacts?: Record<string, Record<string, string>>
}) {
  const config = actorKinds[kind]
  const router = useRouter(), user = useSessionUser()
  const canEditAthlete = kind === "athletes" && !!user && !user.mustChangePassword && (user.superAdmin || user.type === "ADMIN" && user.readBlocks.includes("AUT-SPT"))
  const [query, setQuery] = useState("")
  const [sex, setSex] = useState("all")
  const [status, setStatus] = useState("all")
  const [qualification, setQualification] = useState("all")
  const [sort, setSort] = useState("name-asc")
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [selectedId, setSelectedId] = useState("")
  const [editor, setEditor] = useState<{ id?: string } | null>(null)
  const [savedEdits, setSavedEdits] = useState<Record<string, { revision: string; values: AthleteValues }>>({})
  const editorTrigger = useRef<HTMLElement | null>(null)
  const viewTrigger = useRef<HTMLElement | null>(null)

  // Synchronise instantanément l'éditeur avec les révisions/valeurs déjà confirmées par le serveur
  // pour permettre des modifications consécutives sans recharger la page ni subir de faux conflit 409.
  const effectiveEditors = useMemo<AthleteEditorCollection | undefined>(() => {
    if (!athleteEditors) return undefined
    const ids = Object.keys(savedEdits)
    if (!ids.length) return athleteEditors
    const records = { ...athleteEditors.records }
    for (const id of ids) {
      const saved = savedEdits[id]
      if (!saved || records[id]?.revision === saved.revision) continue
      records[id] = {
        revision: saved.revision,
        values: athleteEditors.fields.map(field => saved.values[field] ?? ""),
      }
    }
    return { ...athleteEditors, records }
  }, [athleteEditors, savedEdits])

  // Met à jour immédiatement la liste et la fiche détaillée après une sauvegarde confirmée.
  const effectiveActors = useMemo<Actor[]>(() => {
    const ids = Object.keys(savedEdits)
    if (!ids.length) return actors
    const options = athleteEditors?.options
    return actors.map(actor => {
      const saved = savedEdits[actor.id]
      if (!saved) return actor
      const v = saved.values
      const nextLeagueId = v.id_ligue !== undefined ? v.id_ligue : actor.leagueId || ""
      const leagueMatch = nextLeagueId ? options?.leagues.find(option => option.value === nextLeagueId) : undefined
      const leagueChanged = v.id_ligue !== undefined && v.id_ligue !== (actor.leagueId || "")
      return {
        ...actor,
        name: v.nom_complet !== undefined ? v.nom_complet : actor.name,
        sex: optionLabel(options?.sexes, v.id_sexe, actor.sex),
        birth: v.date_naissance !== undefined ? v.date_naissance : actor.birth,
        nationality: v.nationalite !== undefined ? v.nationalite : actor.nationality,
        affiliation: v.date_affiliation !== undefined ? v.date_affiliation : actor.affiliation,
        status: optionLabel(options?.statuses, v.statut, actor.status),
        bwf: v.id_bwf !== undefined ? v.id_bwf : actor.bwf,
        leagueId: nextLeagueId,
        leagueName: leagueChanged
          ? nextLeagueId
            ? leagueMatch?.label || `Ligue introuvable ou ambiguë (${nextLeagueId})`
            : "Non renseignée"
          : actor.leagueName,
        leagueShortName: leagueChanged ? "" : actor.leagueShortName,
        leagueResolved: leagueChanged ? Boolean(leagueMatch) : actor.leagueResolved,
      }
    })
  }, [actors, savedEdits, athleteEditors?.options])

  const openEditor = useCallback((id?: string) => {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setEditor({ id })
  }, [])
  const viewActor = useCallback((actor: Actor) => {
    viewTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelectedId(actor.id)
    requestAnimationFrame(() => window.scrollTo(0, 0))
  }, [])
  const backToList = () => {
    setSelectedId("")
    requestAnimationFrame(() => { if (viewTrigger.current?.isConnected) viewTrigger.current.focus(); else document.getElementById("actor-search")?.focus() })
  }

  const selected = selectedId ? effectiveActors.find(actor => actor.id === selectedId) : undefined
  const edited = editor?.id ? effectiveActors.find(actor => actor.id === editor.id) : undefined
  const contactId = selected?.id || (!canEditAthlete ? edited?.id : "") || ""

  // Résout les coordonnées directement en mémoire lorsqu'elles ont déjà été projetées côté serveur
  // (aucun appel réseau ni « Chargement des coordonnées... » inutile à l'ouverture de la fiche).
  const preloadedContact = useMemo<ActorContactState | null>(() => {
    if (!contactId) return null
    const fromEditor = selectAthleteEditor(effectiveEditors, contactId)
    if (fromEditor) return { id: contactId, data: contactFromEditorValues(fromEditor.values), error: "" }
    const fromBulk = preloadedContacts?.[contactId]
    if (fromBulk) return { id: contactId, data: fromBulk, error: "" }
    return null
  }, [contactId, effectiveEditors, preloadedContacts])

  const [fetchedContact, setFetchedContact] = useState<ActorContactState>({ id: "", data: null, error: "" })
  const [retry, setRetry] = useState(0)

  const onSaved = (result: AthleteSaveResult) => {
    setSavedEdits(current => ({
      ...current,
      [result.id]: { revision: result.revision, values: result.values },
    }))
    setEditor(null)
    toast.success("Les modifications de l’athlète sont enregistrées.")
    if (result.warning) toast.warning(result.warning)
    router.refresh()
  }

  useEffect(() => {
    const listener = (event: Event) => {
      if ((event as CustomEvent<string>).detail === `/${kind}`) { setSelectedId(""); setEditor(null) }
    }
    window.addEventListener("feaco:navigate", listener)
    return () => window.removeEventListener("feaco:navigate", listener)
  }, [kind])

  useEffect(() => {
    if (!contactId || preloadedContact) return
    const controller = new AbortController()
    let active = true
    setFetchedContact({ id: contactId, data: null, error: "" })
    void fetch(`/api/febadco/actors/${kind}/${encodeURIComponent(contactId)}`, { cache: "no-store", credentials: "same-origin", signal: controller.signal }).then(async response => {
      const json = await response.json()
      if (!response.ok) throw new Error(typeof json.error === "string" ? json.error : "Lecture impossible.")
      if (!json.contact || typeof json.contact !== "object" || Array.isArray(json.contact)) throw new Error("Réponse de coordonnées invalide.")
      if (active) setFetchedContact({ id: contactId, data: json.contact, error: "" })
    }).catch(error => { if (active) setFetchedContact({ id: contactId, data: null, error: error instanceof Error ? error.message : "Lecture impossible." }) })
    return () => { active = false; controller.abort() }
  }, [kind, contactId, preloadedContact, retry])

  const contact = preloadedContact || fetchedContact

  const index = useMemo(() => indexActorList(effectiveActors), [effectiveActors])
  const ordered = useMemo(() => orderActorList(index, sort), [index, sort])
  const rows = useMemo(() => filterActorList(ordered, { query, sex, status, qualification }), [ordered, query, sex, status, qualification])
  const pages = Math.max(1, Math.ceil(rows.length / size)), current = Math.min(page, pages), start = (current - 1) * size
  const visible = useMemo(() => rows.slice(start, start + size), [rows, start, size])
  const filters = [{ label: "Sexe", value: sex, set: setSex, options: index.choices.sex }, { label: "Statut", value: status, set: setStatus, options: index.choices.status }, ...(config.field ? [{ label: config.qualificationLabel, value: qualification, set: setQualification, options: index.choices.qualification }] : [])]

  const listTable = useMemo(() => (<ActorTable editMode={canEditAthlete ? "edit" : "preview"} title={config.title} items={visible} onView={viewActor} onEdit={actor => openEditor(actor.id)} emptyMessage={effectiveActors.length ? "Aucun acteur ne correspond à la recherche et aux filtres." : "Aucun acteur enregistré dans cette catégorie."} showId={false} showCount={false} firstColumn={{ label: "Licence", value: actor => actor.id }} beforeNationalIdColumn={kind === "athletes" ? { label: "ID national", value: actor => actor.nationalId || "" } : undefined} nationalIdLabel="ID BWF" showLeague showAffiliation={kind !== "athletes"} fallbackImage={{ src: "/Image%201.png", alt: "Logo FEBADCO" }} personPlaceholder stackSexAge extraColumn={config.field ? { label: config.qualificationLabel, value: actor => actor.qualification } : undefined} toRow={actor => ({ id: actor.id, nomComplet: actor.name, sexe: actor.sex, dateNaissance: actor.birth, dateAffiliation: actor.affiliation, ligueNom: actor.leagueShortName || actor.leagueName || (actor.leagueId ? `Ligue non résolue (${actor.leagueId})` : "Non renseignée"), idNational: actor.bwf, idFivb: "", avatarDriveId: "", avatarDriveUrl: "", statut: actor.status, niveau: actor.qualification, grade: actor.qualification, specialite: actor.qualification })} />), [effectiveActors.length, visible, config, kind, viewActor, openEditor, canEditAthlete])

  return <>
    <Header title={selected ? `Fiche ${singular[kind]}` : config.title} subtitle={selected ? "Acteur affilié directement à la FEBADCO" : kind === "athletes" ? "Liste des athlètes FEBADCO" : `Liste et consultation des ${config.title.toLowerCase()}`} />
    <div className="min-w-0 space-y-5 p-4 sm:p-6">
      {anomalies > 0 && <p role="alert" className="rounded-lg border p-3 text-sm">{anomalies} ligne(s) sans identifiant ou en doublon exclue(s). Les données source doivent être vérifiées.</p>}
      <div hidden={!!selected} className="min-w-0 space-y-5">
        <div className={kind === "athletes" ? "flex justify-end" : "flex flex-wrap items-center justify-between gap-3"}>{kind !== "athletes" && <p className="text-sm text-muted-foreground">Registre fédéral</p>}<div className="flex flex-wrap gap-2">{kind !== "athletes" && <DashboardRefreshButton />}<Button className="bg-brand-gold text-[#071827] hover:bg-brand-gold/90" onClick={() => openEditor()}><Plus className="size-4" />{kind === "athletes" ? "Créer un athlète" : `Ajouter un ${singular[kind]}`}</Button></div></div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1 basis-full space-y-1.5 sm:basis-[240px]"><Label htmlFor="actor-search">Recherche</Label><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input id="actor-search" type="search" aria-label="Rechercher" placeholder="Rechercher par licence, nom…" className="pl-9" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></div></div>
          {filters.map((filter, index) => <div key={filter.label} className="w-full space-y-1.5 sm:w-[160px]"><Label htmlFor={`actor-filter-${index}`}>{filter.label}</Label><Select value={filter.value} onValueChange={value => { filter.set(value); setPage(1) }}><SelectTrigger id={`actor-filter-${index}`} className="w-full" aria-label={filter.label}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tous</SelectItem>{filter.options.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select></div>)}
          {kind !== "athletes" && <div className="w-full space-y-1.5 sm:w-[240px]"><Label htmlFor="actor-sort">Trier par</Label><Select value={sort} onValueChange={value => { setSort(value); setPage(1) }}><SelectTrigger id="actor-sort" className="w-full" aria-label="Trier par"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="name-asc">Nom complet</SelectItem><SelectItem value="name-desc">Nom Z → A</SelectItem><SelectItem value="id-asc">Licence : ordre croissant</SelectItem><SelectItem value="id-desc">Licence : ordre décroissant</SelectItem></SelectContent></Select></div>}
        </div>
        {listTable}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><Label htmlFor="actor-page-size">Afficher</Label><Select value={String(size)} onValueChange={value => { setSize(Number(value)); setPage(1) }}><SelectTrigger id="actor-page-size" className="w-[70px]" aria-label="Lignes par page"><SelectValue /></SelectTrigger><SelectContent>{[10, 25, 50, 100].map(value => <SelectItem key={value} value={String(value)}>{value}</SelectItem>)}</SelectContent></Select><span role="status">{rows.length ? start + 1 : 0}–{Math.min(start + size, rows.length)} sur {rows.length}</span></div>
          <nav aria-label={`Pagination des ${config.title.toLowerCase()}`} className="flex items-center gap-2"><Button variant="outline" size="sm" aria-label="Page précédente" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft className="size-4" /></Button><span className="text-sm text-muted-foreground">Page {current} sur {pages}</span><Button variant="outline" size="sm" aria-label="Page suivante" disabled={current === pages} onClick={() => setPage(current + 1)}><ChevronRight className="size-4" /></Button></nav>
        </div>
      </div>
      {selected && <FebadcoActorDetail kind={kind} actor={selected} contact={contact} canEdit={canEditAthlete} onBack={backToList} onEdit={() => openEditor(selected.id)} onRetry={() => setRetry(value => value + 1)} />}
      {editor && <FebadcoActorForm kind={kind} actor={edited} editorData={edited ? selectAthleteEditor(effectiveEditors, edited.id) : undefined} contact={contact} canEdit={canEditAthlete} onSaved={onSaved} onClose={() => setEditor(null)} onRestoreFocus={() => { if (editorTrigger.current?.isConnected) editorTrigger.current.focus(); else document.getElementById("actor-search")?.focus() }} />}
    </div>
  </>
}
