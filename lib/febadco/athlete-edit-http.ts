// @ts-expect-error Explicit extension required by the Node test runner.
import { loadAthleteEditor, updateAthlete, AthleteEditFailure } from "./athlete-edit.ts"
import type { AthleteEditStore } from "./athlete-edit.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { AuthFailure } from "./auth/service.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { isMutationOriginAllowed } from "./auth/request-origin.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { readAuthJson } from "./auth/request-body.ts"

type Dependencies = { authorize(): Promise<{ id: string }>; store(): AthleteEditStore; audit?(userId: string, id: string, fields: string[]): Promise<void> }
const headers = { "Cache-Control": "private, no-store" }
function failure(error: unknown) {
  if (error instanceof AuthFailure) return Response.json({ error: error.status === 401 ? "Reconnectez-vous pour modifier cet athlète." : error.status === 403 ? "Votre compte n’est pas autorisé à modifier les athlètes." : "Vérification des droits indisponible." }, { status: error.status, headers })
  if (error instanceof AthleteEditFailure) return Response.json({ error: error.message, fields: error.fields }, { status: error.status, headers })
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  return Response.json({ error: code === 403 ? "Le classeur refuse l’écriture. Vérifiez les droits Éditeur du compte de service." : "Enregistrement ou lecture non confirmé. Rechargez la fiche pour vérifier son état." }, { status: 503, headers })
}
export async function athleteEditorGet(id: string, deps: Dependencies) {
  try { await deps.authorize(); return Response.json({ editor: await loadAthleteEditor(deps.store(), id) }, { headers }) } catch (error) { return failure(error) }
}
export async function athleteEditorPatch(request: Request, id: string, deps: Dependencies) {
  if (!isMutationOriginAllowed(request)) return Response.json({ error: "Origine de la demande refusée." }, { status: 403, headers })
  try {
    const user = await deps.authorize()
    if (!(request.headers.get("content-type") || "").startsWith("application/json")) throw new AthleteEditFailure("Demande JSON attendue.")
    let body: unknown
    try { body = await readAuthJson(request, 16384) } catch { throw new AthleteEditFailure("Demande invalide ou trop volumineuse.") }
    const saved = await updateAthlete(deps.store(), id, body)
    let warning: string | undefined
    if (saved.changed.length && deps.audit) {
      try { await deps.audit(user.id, id, saved.changed) } catch {
        console.error("[febadco-athlete-update] AUDIT_UNAVAILABLE")
        warning = "Les modifications sont enregistrées, mais leur journalisation est momentanément indisponible."
      }
    }
    return Response.json({ ok: true, ...saved, ...(warning ? { warning } : {}) }, { headers })
  } catch (error) { return failure(error) }
}
