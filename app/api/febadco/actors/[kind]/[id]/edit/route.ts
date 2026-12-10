import { athleteEditorGet } from "@/lib/febadco/athlete-edit-http"
import { athleteEditDependencies } from "@/lib/febadco/athlete-edit-server"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params
  if (kind !== "athletes") return Response.json({ error: "Formulaire indisponible pour cette catégorie." }, { status: 404, headers: { "Cache-Control": "private, no-store" } })
  return athleteEditorGet(id, athleteEditDependencies)
}
