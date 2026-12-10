// @ts-expect-error Explicit extension required by the Node test runner.
import { actorKinds, loadActors, planProjection, resolveActorLeagues } from "./actors-domain.ts"
import type { ActorKind } from "./actors-domain.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { loadAthleteEditors } from "./athlete-edit.ts"
import type { AthleteEditorCollection, AthleteEditorData } from "./athlete-edit-fields.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { selectAthleteEditor } from "./athlete-edit-fields.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { createPageReadScope } from "./page-read-scope.ts"
import type { PageRead } from "./page-read-scope.ts"

const CONTACT_FIELDS = ["lieu_naissance", "telephone", "email", "adresse", "observations"] as const

export function compactAthleteEditors(editors: Record<string, AthleteEditorData>): AthleteEditorCollection | undefined {
  const first = Object.values(editors)[0]
  if (!first) return undefined
  return { fields: first.fields, options: first.options, referencesReady: first.referencesReady, leaguesReady: first.leaguesReady,
    records: Object.fromEntries(Object.values(editors).map(({ id, revision, values }) => [id, { revision, values: first.fields.map(field => values[field] || "") }])) }
}
// Used by the audit to prove lossless payload compaction.
export function expandAthleteEditors(collection: AthleteEditorCollection | undefined): Record<string, AthleteEditorData> {
  if (!collection) return {}
  return Object.fromEntries(Object.keys(collection.records).map(id => [id, selectAthleteEditor(collection, id)!]))
}

async function loadBulkContacts(kind: ActorKind, read: PageRead): Promise<Record<string, Record<string, string>>> {
  const config = actorKinds[kind]
  const headerRange = `'${config.sheet}'!1:1`
  const headers = await read("acteurs", [headerRange])
  const plan = planProjection(
    { sheet: config.sheet, required: [config.id], optional: [...CONTACT_FIELDS] },
    headers[headerRange] ?? [],
  )
  const data = await read("acteurs", plan.map(field => field.range))
  if (plan.some(field => !data[field.range])) return {}
  const idField = plan.find(field => field.field === config.id)!
  const ids = data[idField.range]
  const contactFields = plan.filter(field => field.field !== config.id)
  const contacts: Record<string, Record<string, string>> = Object.create(null)
  const duplicates = new Set<string>()
  ids.forEach((row, index) => {
    const id = String(row[0] ?? "").trim()
    if (!id || duplicates.has(id)) return
    if (contacts[id]) { delete contacts[id]; duplicates.add(id); return }
    contacts[id] = Object.fromEntries(
      contactFields.map(field => [field.field, String(data[field.range][index]?.[0] ?? "").trim()]),
    )
  })
  return { ...contacts }
}

export async function loadActorPageData(kind: ActorKind, source: PageRead, editable: boolean) {
  const read = createPageReadScope(source)
  const [data, editors, contacts] = await Promise.all([
    loadActors(kind, read),
    kind === "athletes" && editable
      ? loadAthleteEditors({ read, write: async () => { throw new Error("PAGE_READ_ONLY") } }).catch(() => ({}))
      : Promise.resolve({}),
    kind !== "athletes" && editable
      ? loadBulkContacts(kind, read).catch(() => undefined)
      : Promise.resolve(undefined),
  ])
  const actors = await resolveActorLeagues(data.actors, ranges => read("territoire", ranges))
  return { ...data, actors, editors: compactAthleteEditors(editors), ...(contacts ? { contacts } : {}) }
}
