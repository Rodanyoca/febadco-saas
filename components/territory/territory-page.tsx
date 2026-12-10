import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { Header } from "@/components/dashboard/header"
import { DashboardRefreshButton } from "@/components/dashboard/dashboard-refresh-button"
import { loadTerritory, territoryKinds, type TerritoryKind, type TerritoryData } from "@/lib/febadco/territory-domain"
import { readTerritorialSheets } from "@/lib/febadco/sheets-server"
import { TerritoryClient } from "./territory-client"
import { guardPage } from "@/lib/febadco/auth/server"

export async function TerritoryPage({ kind, initialId }: { kind: TerritoryKind; initialId?: string }) {
  await guardPage(`/${kind}`)
  let data: TerritoryData | null = null
  try { data = await loadTerritory(readTerritorialSheets) } catch { /* No raw Google error, credentials or demo fallback. */ }
  return (
    <DashboardLayout>
      {data ? (
        <TerritoryClient kind={kind} data={data} initialId={initialId} />
      ) : (
        <>
          <Header title={territoryKinds[kind].title} subtitle="Structure territoriale FEBADCO" />
          <div className="min-w-0 space-y-5 p-4 sm:p-6">
            <div className="flex justify-end">
              <DashboardRefreshButton />
            </div>
            <div role="alert" className="space-y-2 rounded-xl border border-destructive/40 p-4 text-sm">
              <p>Lecture du territoire indisponible. Le service de données est momentanément indisponible. Réessayez dans quelques instants avec Actualiser.</p>
              <p className="text-muted-foreground">Aucune donnée fictive n’est utilisée.</p>
            </div>
          </div>
        </>
      )}
    </DashboardLayout>
  )
}
