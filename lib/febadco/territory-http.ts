// @ts-expect-error Explicit extension required by the Node test runner.
import { loadTerritory, territoryAccess, territoryWriteError, type TerritoryKind } from "./territory-domain.ts"
import type { Matrix } from "./read-client.ts"

const headers = { "Cache-Control": "private, no-store" }
export function rejectTerritoryWrite() {
  return Response.json({ error: territoryWriteError, message: territoryWriteError }, { status: 409, headers })
}
export async function territoryResponse(kind: TerritoryKind, read: (ranges: string[]) => Promise<Record<string, Matrix>>, id?: string) {
  if (!territoryAccess.read) return Response.json({ error: "Lecture non autorisée." }, { status: 403, headers })
  try {
    const data = await loadTerritory(read)
    if (id !== undefined) {
      const record = data.records[kind].find(row => row.id === id)
      return record ? Response.json({ record }, { headers }) : Response.json({ error: "Structure introuvable ou identifiant ambigu." }, { status: 404, headers })
    }
    return Response.json({ [kind]: data.records[kind], anomalies: data.anomalies, access: territoryAccess }, { headers })
  } catch {
    return Response.json({ error: "Lecture du territoire indisponible. Vérifiez la configuration, les droits Google et les en-têtes." }, { status: 503, headers })
  }
}
