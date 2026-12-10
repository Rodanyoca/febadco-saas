export const athleteEditableFields = ["nom_complet", "id_sexe", "date_naissance", "lieu_naissance", "nationalite", "statut", "telephone", "email", "adresse", "date_affiliation", "id_bwf", "id_ligue", "observations"] as const
export type AthleteField = typeof athleteEditableFields[number]
export type AthleteValues = Partial<Record<AthleteField, string>>
export type AthleteOption = { value: string; label: string }
export type AthleteEditorData = {
  id: string; revision: string; values: AthleteValues; fields: AthleteField[];
  options: { sexes: AthleteOption[]; statuses: AthleteOption[]; leagues: AthleteOption[] };
  referencesReady: boolean; leaguesReady: boolean
}
export type AthleteEditorCollection = Omit<AthleteEditorData, "id" | "revision" | "values"> & {
  records: Record<string, { revision: string; values: string[] }>
}
export function selectAthleteEditor(collection: AthleteEditorCollection | undefined, id: string): AthleteEditorData | undefined {
  const record = collection?.records[id]
  if (!record) return undefined
  const { fields, options, referencesReady, leaguesReady } = collection!
  const shared = { fields, options, referencesReady, leaguesReady }
  return { ...shared, id, revision: record.revision, values: Object.fromEntries(shared.fields.map((field, index) => [field, record.values[index]])) }
}
export const athleteFieldLabels: Record<AthleteField, string> = { nom_complet: "Nom complet", id_sexe: "Sexe", date_naissance: "Date de naissance", lieu_naissance: "Lieu de naissance", nationalite: "Nationalité", statut: "Statut", telephone: "Téléphone", email: "E-mail", adresse: "Adresse", date_affiliation: "Date d’affiliation", id_bwf: "ID BWF", id_ligue: "Ligue de rattachement", observations: "Observations" }
export const athleteFieldLimits: Record<AthleteField, number> = { nom_complet: 200, id_sexe: 80, date_naissance: 10, lieu_naissance: 200, nationalite: 100, statut: 80, telephone: 64, email: 254, adresse: 500, date_affiliation: 10, id_bwf: 80, id_ligue: 80, observations: 2000 }
export const athleteEditSections: Array<{ title: string; fields: AthleteField[] }> = [
  { title: "Identification", fields: ["nom_complet", "id_sexe", "date_naissance", "lieu_naissance", "nationalite", "statut"] },
  { title: "Coordonnées", fields: ["telephone", "email", "adresse"] },
  { title: "Affiliation et rattachement", fields: ["date_affiliation", "id_bwf", "id_ligue"] },
  { title: "Complément", fields: ["observations"] },
]
