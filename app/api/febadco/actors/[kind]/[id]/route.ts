import {NextResponse} from "next/server"
import {actorKinds,loadActorContact,type ActorKind} from "@/lib/febadco/actors-domain"
import {readFebadcoSheets} from "@/lib/febadco/sheets-server"
import {requireBlock} from "@/lib/febadco/auth/server"
import {authError} from "@/lib/febadco/auth/http"
import {athleteEditorPatch} from "@/lib/febadco/athlete-edit-http"
import {athleteEditDependencies} from "@/lib/febadco/athlete-edit-server"
export async function PATCH(request:Request,{params}:{params:Promise<{kind:string;id:string}>}){
  const {kind,id}=await params
  if(kind!=="athletes")return Response.json({error:"Les écritures de cette catégorie restent indisponibles."},{status:409})
  return athleteEditorPatch(request,id,athleteEditDependencies)
}
export async function GET(_request:Request,{params}:{params:Promise<{kind:string;id:string}>}){
  try{await requireBlock("AUT-SPT")}catch(error){return authError(error)}
  const {kind,id}=await params
  if(!Object.prototype.hasOwnProperty.call(actorKinds,kind)||!id.trim())return NextResponse.json({error:"Acteur introuvable."},{status:404})
  try{return NextResponse.json({contact:await loadActorContact(kind as ActorKind,id,readFebadcoSheets)},{headers:{"Cache-Control":"private, no-store"}})}catch(error){
    const code=error instanceof Error?error.message:""
    const status=code==="ACTOR_NOT_FOUND"?404:code==="ACTOR_AMBIGUOUS"?409:503
    return NextResponse.json({error:status===404?"Acteur introuvable.":status===409?"Identifiant dupliqué : fiche à vérifier.":"Lecture de la fiche impossible. Réessayez dans quelques instants."},{status})
  }
}
