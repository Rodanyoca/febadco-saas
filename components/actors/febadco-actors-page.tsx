import {DashboardLayout} from "@/components/dashboard/dashboard-layout"
import {Header} from "@/components/dashboard/header"
import {DashboardRefreshButton} from "@/components/dashboard/dashboard-refresh-button"
import {actorKinds,type ActorKind} from "@/lib/febadco/actors-domain"
import {readFebadcoSheets,readTerritorialSheets} from "@/lib/febadco/sheets-server"
import {FebadcoActorsClient} from "./febadco-actors-client"
import {loadActorPageData} from "@/lib/febadco/actor-page-data"
import {can} from "@/lib/febadco/auth/authorization"
import {guardPage} from "@/lib/febadco/auth/server"

export async function FebadcoActorsPage({kind}:{kind:ActorKind}){
  const principal = await guardPage(`/${kind}`)
  let data:Awaited<ReturnType<typeof loadActorPageData>>|null=null
  try {
    data = await loadActorPageData(kind, (book,ranges) => book === "territoire" ? readTerritorialSheets(ranges) : readFebadcoSheets(book,ranges), can(principal,["AUT-SPT"],"WRITE"))
  } catch { /* No demo fallback or raw source errors. */ }
  return <DashboardLayout>{data?<FebadcoActorsClient key={kind} kind={kind} actors={data.actors} athleteEditors={data.editors} preloadedContacts={data.contacts} anomalies={data.anomalies}/>:<><Header title={actorKinds[kind].title} subtitle="Registre des acteurs affiliés à la FEBADCO"/><div className="min-w-0 space-y-5 p-4 sm:p-6"><div className="flex justify-end"><DashboardRefreshButton/></div><div role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">Lecture du registre impossible. Le service de données est momentanément indisponible. Réessayez dans quelques instants avec Actualiser. Aucune donnée fictive n’est utilisée.</div></div></>}</DashboardLayout>
}
