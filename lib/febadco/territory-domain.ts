import type { Matrix } from "./read-client.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { planProjection } from "./actors-domain.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { formatDateForSheet } from "../compact-date.ts"

export const territoryKinds = {
  ligues: { title: "Ligues", singular: "ligue", sheet: "LIGUES", id: "id_ligue", name: "nom_ligue", fields: ["pseudo_ligue", "email_ligue", "id_province", "statut", "observations"] },
  ententes: { title: "Ententes", singular: "entente", sheet: "ENTENTES", id: "id_entente", name: "nom_entente", fields: ["code_entente", "pseudo_entente", "id_ligue", "id_ville", "email_entente", "statut", "observations"] },
  clubs: { title: "Clubs", singular: "club", sheet: "CLUBS", id: "id_club", name: "nom_club", fields: ["id_categorie", "id_sexe", "date_affiliation", "id_ville", "id_entente", "id_ligue", "statut", "observations"] },
} as const
export type TerritoryKind = keyof typeof territoryKinds
export type TerritoryResponsible = { id: string; role: string; name: string; phone: string; email: string }
export type TerritoryRecord = { id: string; name: string; shortName: string; email: string; status: string; parentId: string; parentName: string; leagueName: string; provinceName?: string; responsiblePeople?: TerritoryResponsible[]; fields: Record<string, string>; issues: string[] }
export type TerritoryData = { records: Record<TerritoryKind, TerritoryRecord[]>; anomalies: number; provinceSource?: "ready" | "unavailable"; responsibleSource?: "ready" | "unavailable" }
export const territoryWriteError = "Enregistrement indisponible : les écritures FEBADCO restent verrouillées. Ce registre est en lecture seule."
export const territoryAccess = { read: true, create: false, update: false } as const
const kinds = Object.keys(territoryKinds) as TerritoryKind[]
const reference = (id: string, index: Map<string, TerritoryRecord>) => !id ? "Non renseigné" : index.get(id)?.name || (index.has(id) ? "Nom non renseigné" : `Référence introuvable (${id})`)

export async function loadTerritory(read: (ranges: string[]) => Promise<Record<string, Matrix>>): Promise<TerritoryData> {
  const headers = await read(kinds.map(kind => `'${territoryKinds[kind].sheet}'!1:1`))
  const plans = kinds.map(kind => {
    const config = territoryKinds[kind]
    return { kind, config, fields: planProjection({ sheet: config.sheet, required: [config.id, config.name, ...config.fields], optional: [] }, headers[`'${config.sheet}'!1:1`] ?? []) }
  })
  const values = await read(plans.flatMap(plan => plan.fields.map(field => field.range)))
  const records: TerritoryData["records"] = { ligues: [], ententes: [], clubs: [] }
  let anomalies = 0
  for (const { kind, config, fields } of plans) {
    if (fields.some(field => !values[field.range])) throw new Error("SOURCE_INCOMPLETE")
    const count = Math.max(0, ...fields.map(field => values[field.range].length))
    const rows: Record<string, string>[] = []
    const counts = new Map<string, number>()
    for (let i = 0; i < count; i++) {
      const row = Object.fromEntries(fields.map(field => [field.field, String(values[field.range][i]?.[0] ?? "").trim()]))
      if (!Object.values(row).some(Boolean)) continue
      rows.push(row)
      if (row[config.id]) counts.set(row[config.id], (counts.get(row[config.id]) ?? 0) + 1)
    }
    for (const row of rows) {
      const id = row[config.id]
      if (!id || counts.get(id) !== 1) { anomalies++; continue }
      records[kind].push({ id, name: row[config.name], shortName: row[`pseudo_${config.singular}`] || "", email: row[`email_${config.singular}`] || "", status: row.statut, parentId: kind === "clubs" ? row.id_entente : kind === "ententes" ? row.id_ligue : "", parentName: "", leagueName: "", fields: row, issues: [] })
    }
  }
  const leagues = new Map(records.ligues.map(row => [row.id, row]))
  const agreements = new Map(records.ententes.map(row => [row.id, row]))
  for (const row of records.ententes) {
    row.parentName = reference(row.parentId, leagues)
    row.leagueName = row.parentName
    if (row.parentId && !leagues.has(row.parentId)) row.issues.push("Ligue de rattachement introuvable.")
  }
  for (const row of records.clubs) {
    row.parentName = reference(row.parentId, agreements)
    const parent = agreements.get(row.parentId)
    row.leagueName = parent ? reference(parent.parentId, leagues) : row.parentId ? "Indéterminée : entente introuvable" : "Non renseignée"
    if (row.parentId && !parent) row.issues.push("Entente de rattachement introuvable.")
    if (row.fields.id_ligue && parent && row.fields.id_ligue !== parent.parentId) row.issues.push("La ligue enregistrée diffère de celle de l’entente. Aucune correction automatique.")
  }
  // These two sources belong to the same configured FEBADCO territorial workbook.
  // Keep their failures distinct from an empty source, without hiding the base territory.
  const data: TerritoryData = { records, anomalies, provinceSource: "unavailable", responsibleSource: "unavailable" }
  const projected = async (sheet: string, required: string[], optional: string[] = []) => {
    const range = `'${sheet}'!1:1`
    const header = await read([range])
    const plan = planProjection({ sheet, required, optional }, header[range] ?? [])
    const values = await read(plan.map(field => field.range))
    if (plan.some(field => !values[field.range])) throw new Error("SOURCE_INCOMPLETE")
    const count = Math.max(0, ...plan.map(field => values[field.range].length))
    return Array.from({ length: count }, (_, i) => Object.fromEntries(plan.map(field => [field.field, String(values[field.range][i]?.[0] ?? "").trim()])))
  }
  try {
    const provinces = await projected("PROVINCES", ["id_province", "nom_province"], ["observations"])
    const index = new Map<string, typeof provinces>()
    for (const province of provinces) {
      if (province.id_province) index.set(province.id_province, [...(index.get(province.id_province) ?? []), province])
    }
    for (const league of records.ligues) {
      const id = league.fields.id_province
      const matches = index.get(id) ?? []
      league.provinceName = !id ? "Non renseignée" : matches.length === 1 && matches[0].nom_province ? matches[0].nom_province : `Province introuvable ou ambiguë (${id})`
      if (matches.length === 1 && matches[0].observations) league.issues.push(matches[0].observations)
    }
    data.provinceSource = "ready"
  } catch { /* No cross-workbook fallback or guessed geographic label. */ }
  try {
    const people = await projected("RESPONSABLES", ["id_responsable", "type_entite", "id_entite", "fonction", "nom_complet", "telephone", "email", "statut"])
    const counts = new Map<string, number>()
    for (const person of people) if (person.id_responsable) counts.set(person.id_responsable, (counts.get(person.id_responsable) ?? 0) + 1)
    const targets = new Map(kinds.flatMap(kind => records[kind].map(row => [`${territoryKinds[kind].singular.toUpperCase()}:${row.id}`, row] as const)))
    for (const person of people) {
      if (!Object.values(person).some(Boolean) || person.statut === "INACTIF") continue
      const target = targets.get(`${person.type_entite}:${person.id_entite}`)
      if (!target || !person.nom_complet || !person.fonction || person.statut !== "ACTIF" || counts.get(person.id_responsable) !== 1) { data.anomalies++; continue }
      target.responsiblePeople ??= []
      target.responsiblePeople.push({ id: person.id_responsable, role: person.fonction, name: person.nom_complet, phone: person.telephone, email: person.email })
    }
    data.responsibleSource = "ready"
  } catch { /* An unreadable source must never appear as no appointment. */ }
  return data
}

// Validations préparatoires partagées ; elles n'autorisent aucune persistance.
export function validateTerritoryInput(kind: TerritoryKind, input: Record<string, string>, data: TerritoryData, current?: TerritoryRecord) {
  const errors: Record<string, string> = {}
  const config = territoryKinds[kind]
  if (!input[config.name]?.trim()) errors[config.name] = "Le nom est obligatoire."
  const email = input[`email_${config.singular}`]?.trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors[`email_${config.singular}`] = "L’adresse e-mail est invalide."
  if (!["ACTIF", "INACTIF"].includes(input.statut)) errors.statut = "Choisissez ACTIF ou INACTIF."
  if (current && input[config.id] !== current.id) errors[config.id] = "L’identifiant est immuable."
  if (input.date_affiliation) { try { formatDateForSheet(input.date_affiliation) } catch { errors.date_affiliation = "Saisissez une date calendaire valide." } }
  const parentKey = kind === "clubs" ? "id_entente" : "id_ligue"
  if (kind !== "ligues") {
    const parent = data.records[kind === "clubs" ? "ententes" : "ligues"].find(row => row.id === input[parentKey])
    if (!parent) errors[parentKey] = "Sélectionnez une structure existante."
    else if (parent.status !== "ACTIF") errors[parentKey] = "La structure doit être active."
    if (current && input[parentKey] !== current.parentId) errors[parentKey] = "Le changement de parent n’est pas validé."
    if (kind === "clubs" && parent && input.id_ligue !== parent.parentId) errors.id_ligue = "La ligue doit être celle de l’entente."
  }
  return errors
}
