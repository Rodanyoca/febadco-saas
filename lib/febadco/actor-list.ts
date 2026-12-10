import type { Actor } from "./actors-domain.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { compareLabels } from "../sort-utils.ts"

const normalized = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr")
type IndexedActor = { actor: Actor; search: string }
export type ActorFilters = { query: string; sex: string; status: string; qualification: string }

// This index belongs to the current list, never to a shared server cache.
export function indexActorList(actors: Actor[]) {
  const choices = { sex: new Set<string>(), status: new Set<string>(), qualification: new Set<string>() }
  const entries = actors.map(actor => {
    for (const field of ["sex", "status", "qualification"] as const) if (actor[field]) choices[field].add(actor[field])
    return { actor, search: normalized(`${actor.id} ${actor.name} ${actor.nationalId ?? ""} ${actor.bwf}`) }
  })
  return { entries, choices: { sex: [...choices.sex].sort(compareLabels), status: [...choices.status].sort(compareLabels), qualification: [...choices.qualification].sort(compareLabels) } }
}

export function orderActorList(index: ReturnType<typeof indexActorList>, sort: string): IndexedActor[] {
  const field = sort.startsWith("id") ? "id" : "name", direction = sort.endsWith("desc") ? -1 : 1
  return [...index.entries].sort((a, b) => compareLabels(a.actor[field], b.actor[field]) * direction)
}

export function filterActorList(entries: IndexedActor[], filters: ActorFilters): Actor[] {
  const query = normalized(filters.query.trim())
  return entries.filter(({ actor, search }) => (!query || search.includes(query)) && (filters.sex === "all" || actor.sex === filters.sex) && (filters.status === "all" || actor.status === filters.status) && (filters.qualification === "all" || actor.qualification === filters.qualification)).map(entry => entry.actor)
}
