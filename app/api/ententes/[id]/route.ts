import { requireBlock } from "@/lib/febadco/auth/server"
import { authError } from "@/lib/febadco/auth/http"
import { readTerritorialSheets } from "@/lib/febadco/sheets-server"
import { territoryResponse, rejectTerritoryWrite } from "@/lib/febadco/territory-http"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { await requireBlock("AUT-SPT") } catch(error) { return authError(error) }
  const { id } = await params
  return territoryResponse("ententes", readTerritorialSheets, id)
}
export function PATCH() { return rejectTerritoryWrite() }
