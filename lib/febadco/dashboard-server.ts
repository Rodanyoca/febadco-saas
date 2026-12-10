import "server-only"
import {loadDashboard} from "./dashboard-domain"
import {readFebadcoSheets} from "./sheets-server"
import {getPrincipal} from "./auth/server"
import {can} from "./auth/authorization"
export async function loadRealDashboard(){
  const principal=await getPrincipal()
  return loadDashboard(readFebadcoSheets,[...(can(principal,["AUT-SPT"])?["acteurs","competitions"] as const:[]),...(can(principal,["AUT-ADM"])?["activites","documents"] as const:[])])
}
