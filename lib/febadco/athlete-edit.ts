import { createHash } from "node:crypto"
import type { Matrix } from "./read-client.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { planProjection } from "./actors-domain.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { formatDateForSheet } from "../compact-date.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { athleteEditableFields, athleteFieldLimits } from "./athlete-edit-fields.ts"
import type { AthleteField, AthleteValues, AthleteOption, AthleteEditorData } from "./athlete-edit-fields.ts"

export type AthleteEditBook = "acteurs" | "referentiel" | "territoire"
export type AthleteCell = { range: string; values: string[][] }
export type AthleteEditStore = { read(book: AthleteEditBook, ranges: string[]): Promise<Record<string, Matrix>>; write(cells: AthleteCell[]): Promise<void> }
export class AthleteEditFailure extends Error {
  status: number
  fields: Partial<Record<AthleteField, string>>
  constructor(message: string, status = 400, fields: Partial<Record<AthleteField, string>> = {}) { super(message); this.status = status; this.fields = fields }
}
type Snapshot = { id: string; revision: string; values: AthleteValues; fields: AthleteField[]; ranges: Partial<Record<AthleteField, string>>; idRange: string }
function revision(id: string, values: AthleteValues) { return createHash("sha256").update(JSON.stringify([id, Object.keys(values).sort().map(key => [key, values[key as AthleteField]])])).digest("hex") }
function cell(matrix: Matrix | undefined) { return String(matrix?.[0]?.[0] ?? "") }

export async function readAthleteSnapshot(store: AthleteEditStore, id: string): Promise<Snapshot> {
  if (!id || id !== id.trim() || id.length > 120) throw new AthleteEditFailure("Athlète introuvable.", 404)
  const header = "'ATHLETES'!1:1", headers = await store.read("acteurs", [header])
  const plan = planProjection({ sheet: "ATHLETES", required: ["id_athlete", "nom_complet", "statut", "date_affiliation"], optional: [...athleteEditableFields] }, headers[header] || [])
  const idField = plan.find(field => field.field === "id_athlete")!
  const ids = (await store.read("acteurs", [idField.range]))[idField.range]
  if (!ids) throw new AthleteEditFailure("Lecture de l’athlète indisponible.", 503)
  const matches = ids.flatMap((row, i) => String(row[0] ?? "").trim() === id ? [i + 2] : [])
  if (matches.length !== 1) throw new AthleteEditFailure(matches.length ? "Identifiant dupliqué : modification impossible." : "Athlète introuvable.", matches.length ? 409 : 404)
  const cells = plan.map(field => ({ ...field, range: field.range.replace(/2:[A-Z]+$/, String(matches[0])) }))
  const data = await store.read("acteurs", cells.map(field => field.range))
  if (cells.some(field => !data[field.range])) throw new AthleteEditFailure("Lecture de l’athlète incomplète.", 503)
  const idRange = cells.find(field => field.field === "id_athlete")!.range
  if (cell(data[idRange]).trim() !== id) throw new AthleteEditFailure("La ligne a changé. Rechargez la fiche.", 409)
  const editable = cells.filter(field => field.field !== "id_athlete")
  const values = Object.fromEntries(editable.map(field => [field.field, cell(data[field.range])])) as AthleteValues
  return { id, values, revision: revision(id, values), fields: editable.map(field => field.field as AthleteField), ranges: Object.fromEntries(editable.map(field => [field.field, field.range])), idRange }
}

async function options(store: AthleteEditStore, book: AthleteEditBook, specs: Array<{ sheet: string; id: string; label: string }>) {
  const headers = await store.read(book, specs.map(spec => `'${spec.sheet}'!1:1`))
  const plans = specs.map(spec => ({ spec, plan: planProjection({ sheet: spec.sheet, required: [spec.id, spec.label], optional: [] }, headers[`'${spec.sheet}'!1:1`] || []) }))
  const data = await store.read(book, plans.flatMap(({ plan }) => plan.map(field => field.range)))
  return plans.map(({ spec, plan }) => {
    if (plan.some(field => !data[field.range])) throw new Error("REFERENCE_INCOMPLETE")
    const ids = data[plan.find(field => field.field === spec.id)!.range], labels = data[plan.find(field => field.field === spec.label)!.range], seen = new Set<string>(), result: AthleteOption[] = []
    for (let i = 0; i < ids.length; i++) {
      const value = String(ids[i]?.[0] ?? "").trim(), label = String(labels[i]?.[0] ?? "").trim()
      if (!value) continue
      if (seen.has(value) || !label) throw new Error("REFERENCE_AMBIGUOUS")
      seen.add(value); result.push({ value, label })
    }
    return result
  })
}
const referenceSpecs = [{ sheet: "SEXES", id: "id_sexe", label: "nom_sexe" }, { sheet: "STATUTS_ACTEURS", id: "id_statut_acteur", label: "nom_statut_acteur" }]
const leagueSpec = [{ sheet: "LIGUES", id: "id_ligue", label: "nom_ligue" }]

// One bulk projection per page, never one source request per athlete.
export async function loadAthleteEditors(store: AthleteEditStore): Promise<Record<string, AthleteEditorData>> {
  const header = "'ATHLETES'!1:1", headers = await store.read("acteurs", [header])
  const plan = planProjection({ sheet: "ATHLETES", required: ["id_athlete", "nom_complet", "statut", "date_affiliation"], optional: [...athleteEditableFields] }, headers[header] || [])
  const data = await store.read("acteurs", plan.map(field => field.range))
  if (plan.some(field => !data[field.range])) throw new AthleteEditFailure("Lecture des athlètes incomplète.", 503)
  const ids = data[plan.find(field => field.field === "id_athlete")!.range]
  const fields = plan.filter(field => field.field !== "id_athlete")
  const [refs, leagues] = await Promise.allSettled([options(store, "referentiel", referenceSpecs), fields.some(field => field.field === "id_ligue") ? options(store, "territoire", leagueSpec) : Promise.resolve([[]])])
  const result: Record<string, AthleteEditorData> = Object.create(null), duplicates = new Set<string>()
  ids.forEach((row, index) => {
    const id = String(row[0] ?? "").trim()
    if (!id || duplicates.has(id)) return
    if (result[id]) { delete result[id]; duplicates.add(id); return }
    const values = Object.fromEntries(fields.map(field => [field.field, String(data[field.range][index]?.[0] ?? "")])) as AthleteValues
    result[id] = { id, values, revision: revision(id, values), fields: fields.map(field => field.field as AthleteField), options: { sexes: refs.status === "fulfilled" ? refs.value[0] : [], statuses: refs.status === "fulfilled" ? refs.value[1] : [], leagues: leagues.status === "fulfilled" ? leagues.value[0] : [] }, referencesReady: refs.status === "fulfilled", leaguesReady: leagues.status === "fulfilled" }
  })
  return { ...result }
}

export async function loadAthleteEditor(store: AthleteEditStore, id: string): Promise<AthleteEditorData> {
  const snapshot = await readAthleteSnapshot(store, id)
  const [refs, leagues] = await Promise.allSettled([options(store, "referentiel", referenceSpecs), snapshot.fields.includes("id_ligue") ? options(store, "territoire", leagueSpec) : Promise.resolve([[]])])
  return { id, revision: snapshot.revision, fields: snapshot.fields, values: snapshot.values, options: { sexes: refs.status === "fulfilled" ? refs.value[0] : [], statuses: refs.status === "fulfilled" ? refs.value[1] : [], leagues: leagues.status === "fulfilled" ? leagues.value[0] : [] }, referencesReady: refs.status === "fulfilled", leaguesReady: leagues.status === "fulfilled" }
}

const editing = new Set<string>()
export async function updateAthlete(store: AthleteEditStore, id: string, payload: unknown) {
  if (editing.has(id)) throw new AthleteEditFailure("Une modification est déjà en cours pour cet athlète.", 409)
  if (editing.size >= 32) throw new AthleteEditFailure("Service occupé. Réessayez dans quelques instants.", 503)
  editing.add(id)
  try {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new AthleteEditFailure("Demande invalide.")
    const body = payload as Record<string, unknown>
    if (Object.keys(body).some(key => !["values", "revision"].includes(key)) || typeof body.revision !== "string" || !/^[a-f0-9]{64}$/.test(body.revision) || !body.values || typeof body.values !== "object" || Array.isArray(body.values)) throw new AthleteEditFailure("Demande invalide. Rechargez le formulaire.")
    const proposed = body.values as Record<string, unknown>, names = Object.keys(proposed)
    if (!names.length || names.some(name => !(athleteEditableFields as readonly string[]).includes(name))) throw new AthleteEditFailure("Champ non modifiable ou aucune modification.")
    const snapshot = await readAthleteSnapshot(store, id)
    if (snapshot.revision !== body.revision) throw new AthleteEditFailure("Cette fiche a été modifiée depuis son ouverture. Rechargez les données avant d’enregistrer.", 409)
    const changed: AthleteValues = {}, errors: Partial<Record<AthleteField, string>> = {}
    for (const name of names) {
      const field = name as AthleteField, raw = proposed[field]
      if (!snapshot.fields.includes(field)) { errors[field] = "Ce champ n’existe pas dans le classeur."; continue }
      if (typeof raw !== "string" || raw.length > athleteFieldLimits[field]) { errors[field] = "Valeur absente, invalide ou trop longue."; continue }
      let value = raw.trim()
      if (["date_naissance", "date_affiliation"].includes(field)) {
        try { value = formatDateForSheet(value) } catch { errors[field] = "Saisissez une date calendaire valide (JJ/MM/AAAA)."; continue }
        if (field === "date_naissance" && value > new Date(Date.now() + 3600000).toISOString().slice(0, 10)) { errors[field] = "La date de naissance ne peut pas être future."; continue }
      }
      if (field === "nom_complet" && !value) errors[field] = "Le nom complet est obligatoire."
      if (field === "email" && value && !/^\S+@\S+\.\S+$/.test(value)) errors[field] = "Saisissez une adresse e-mail valide."
      if ((field === "statut" || field === "id_sexe") && !value) errors[field] = "Sélectionnez une valeur de référence."
      if (value !== snapshot.values[field]) changed[field] = value
    }
    if (Object.keys(errors).length) throw new AthleteEditFailure("Vérifiez les champs indiqués.", 400, errors)
    if (changed.id_sexe !== undefined || changed.statut !== undefined) {
      const [sexes, statuses] = await options(store, "referentiel", referenceSpecs)
      if (changed.id_sexe !== undefined && !sexes.some(option => option.value === changed.id_sexe)) errors.id_sexe = "Sexe non référencé."
      if (changed.statut !== undefined && !statuses.some(option => option.value === changed.statut)) errors.statut = "Statut non référencé."
    }
    if (changed.id_ligue) {
      const [leagues] = await options(store, "territoire", leagueSpec)
      if (!leagues.some(option => option.value === changed.id_ligue)) errors.id_ligue = "Ligue introuvable ou ambiguë."
    }
    if (Object.keys(errors).length) throw new AthleteEditFailure("Vérifiez les champs indiqués.", 400, errors)
    const fields = Object.keys(changed) as AthleteField[]
    if (!fields.length) return { id, revision: snapshot.revision, values: snapshot.values, changed: fields }
    await store.write(fields.map(field => ({ range: snapshot.ranges[field]!, values: [[changed[field]!]] })))
    const ranges = [snapshot.idRange, ...snapshot.fields.map(field => snapshot.ranges[field]!)], confirmed = await store.read("acteurs", ranges)
    if (ranges.some(range => !confirmed[range]) || cell(confirmed[snapshot.idRange]).trim() !== id || fields.some(field => cell(confirmed[snapshot.ranges[field]!]) !== changed[field])) throw new AthleteEditFailure("Enregistrement non confirmé. Rechargez la fiche pour vérifier son état avant de réessayer.", 503)
    const values = Object.fromEntries(snapshot.fields.map(field => [field, cell(confirmed[snapshot.ranges[field]!])])) as AthleteValues
    return { id, values, revision: revision(id, values), changed: fields }
  } finally { editing.delete(id) }
}
