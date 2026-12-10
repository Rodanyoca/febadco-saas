import { requireBlock } from "@/lib/febadco/auth/server"
import { authError } from "@/lib/febadco/auth/http"
import { readTerritorialSheets } from "@/lib/febadco/sheets-server"
import { territoryResponse, rejectTerritoryWrite } from "@/lib/febadco/territory-http"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET() { try { await requireBlock("AUT-SPT") } catch(error) { return authError(error) } return territoryResponse("ententes", readTerritorialSheets) }
export function POST() { return rejectTerritoryWrite() }
