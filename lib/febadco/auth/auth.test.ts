import test from "node:test"
import assert from "node:assert/strict"
import {createHmac} from "node:crypto"
// @ts-expect-error Explicit extension required by the Node test runner.
import {authTable,schemas,directory} from "./schema.ts"
import type {AuthSheet,AuthStore,AuthRow,Principal} from "./schema.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {hashPassword,verifyPassword,isSupportedPasswordHash} from "./password.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {createSessionToken,verifySessionToken,SESSION_TTL_SECONDS} from "./session-token.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {authenticate,login,changePassword,AuthFailure} from "./service.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {can,publicUser,routeBlocks} from "./authorization.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {authConfiguration} from "./config.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {isMutationOriginAllowed} from "./request-origin.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {readAuthJson} from "./request-body.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {prepareFirstAdmin,commitFirstAdmin} from "./bootstrap.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {LOGIN_MESSAGES,validateLoginFields,loginResponseFailure,formatLoginFailureMessage,normalizeLoginDestination} from "./login-contract.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {authDiagnostic} from "./diagnostics.ts"

const password="Fixture-Badminton-2026!",secret="synthetic-session-key-not-for-production-0123456789",hash=hashPassword(password)
async function fixture(){
 const now=new Date().toISOString(),rows:Record<AuthSheet,AuthRow[]>={USERS:[{id_user:"00001",nom_complet:"Compte synthétique",email:"fixture@example.invalid",password_hash:await hash,type_user:"ADMIN",est_super_admin:"FALSE",doit_changer_mot_de_passe:"FALSE",statut:"ACTIF",date_creation:now,date_modification_mot_de_passe:now,derniere_connexion:"",session_version:"1",date_expiration_acces_temporaire:""}],USER_AUTORISATIONS:[{id_user_autorisation:"G001",id_user:"00001",id_bloc_autorisation:"AUT-SPT",statut:"ACTIF",date_debut:"2000-01-01",date_fin:""}],AUTH_TENTATIVES:[],JOURNAL_OPERATIONS:[]}
 let fail=false
 const store:AuthStore={
  async read(names){if(fail)throw new Error("synthetic-source-private-error");return Object.fromEntries(names.map(name=>[name,{headers:[...schemas[name]],rows:structuredClone(rows[name])}]))},
  async append(name,row){if(fail)throw new Error("synthetic-write-failure");rows[name].push({...row})},
  async updateUser(id,values,expected={}){const user=rows.USERS.find(row=>row.id_user===id);if(!user||Object.entries(expected).some(([key,value])=>user[key]!==value))throw new Error("conflict");Object.assign(user,values)},
 }
 return {rows,store,setFailure(value:boolean){fail=value}}
}
const rejected=(code:string)=>(error:unknown)=>error instanceof AuthFailure&&error.code===code

test("diagnostic 503 : étape/code uniquement, sans erreur Google ou secret",()=>{
 const sensitive={code:429,response:{status:429,data:{secret:'PRIVATE'}},message:'PRIVATE',config:{headers:{Authorization:'PRIVATE'},url:'PRIVATE'}}
 const diagnostic=authDiagnostic(sensitive,'login.snapshot')
 assert.deepEqual(diagnostic,{stage:'login.snapshot',category:'UPSTREAM_HTTP',upstreamStatus:429})
 assert.equal(JSON.stringify(diagnostic).includes('PRIVATE'),false)
 assert.deepEqual(authDiagnostic({code:'ECONNRESET',message:'PRIVATE'},'login.audit'),{stage:'login.audit',category:'ECONNRESET'})
 assert.deepEqual(authDiagnostic(new Error('AUTH_CONFIGURATION_INVALID'),'auth.request'),{stage:'auth.request',category:'AUTH_CONFIGURATION_INVALID'})
})

test("panne de snapshot : diagnostic préservé jusqu'au 503",async()=>{
 const f=await fixture();f.setFailure(true)
 await assert.rejects(login({store:f.store,email:'fixture@example.invalid',password,ip:'synthetic',secret}),error=>error instanceof AuthFailure&&error.status===503&&error.diagnostic?.stage==='login.snapshot')
})

test("configuration existante compatible, pas de nouvelle clé ou URL requise",()=>{
 assert.equal(authConfiguration({SESSION_SECRET:secret,FEBADCO_UTILISATEURS_SPREADSHEET_ID:"book"}).spreadsheetId,"book")
 assert.equal(authConfiguration({AUTH_SECRET:secret,FEBADCO_USERS_SPREADSHEET_ID:"book"}).secret,secret)
 assert.throws(()=>authConfiguration({AUTH_SECRET:secret,FEBADCO_USERS_SPREADSHEET_ID:"a",FEBADCO_UTILISATEURS_SPREADSHEET_ID:"b"}))
 assert.throws(()=>authConfiguration({AUTH_SECRET:"short",FEBADCO_USERS_SPREADSHEET_ID:"book"}))
})
test("mapping par en-têtes réordonnés, zéros initiaux et doublons refusés",()=>{
 const headers=[...schemas.USERS].reverse(),values=headers.map(name=>name==='id_user'?'0001':'')
 assert.equal(authTable('USERS',[headers,values]).rows[0].id_user,'0001')
 const booleans=headers.map(name=>name==='est_super_admin'?true:name==='doit_changer_mot_de_passe'?false:'')
 const row=authTable('USERS',[headers,booleans]).rows[0]
 assert.equal(row.est_super_admin,'TRUE');assert.equal(row.doit_changer_mot_de_passe,'FALSE')
 assert.throws(()=>authTable('USERS',[['id_user','id_user']]))
})
test("scrypt du même format que FEBACO/FEVOCO, mots de passe non tronqués",async()=>{
 const encoded=await hash
 assert.equal(isSupportedPasswordHash(encoded),true);assert.equal(await verifyPassword(password,encoded),true)
 assert.equal(await verifyPassword(password+' ',encoded),false)
 assert.equal(isSupportedPasswordHash('plaintext'),false)
 await assert.rejects(hashPassword('short'))
 await assert.rejects(hashPassword('passwordpassword'))
})
test("session minimale signée, altération/expiration/fédération différente refusées",async()=>{
 const now=Math.floor(Date.now()/1000),token=await createSessionToken({idUser:'00001',sessionVersion:1,secret,nowSeconds:now})
 assert.equal((await verifySessionToken({token,secret}))?.id_user,'00001')
 assert.equal(await verifySessionToken({token:token+'x',secret}),null)
 assert.equal(await verifySessionToken({token,secret:'other'}),null)
 assert.equal(await verifySessionToken({token,secret,nowSeconds:now+SESSION_TTL_SECONDS}),null)
 assert.equal(await verifySessionToken({token,secret,nowSeconds:now-1}),null)
 const payload=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString())
 assert.deepEqual(Object.keys(payload).sort(),['audience','exp','iat','id_user','session_version'])
 assert.equal(payload.audience,'FEBADCO')
 const foreign=Buffer.from(JSON.stringify({...payload,audience:'FEVOCO'})).toString('base64url')
 const signedForeign=foreign+'.'+createHmac('sha256',secret).update(Buffer.from(foreign,'base64url')).digest('base64url')
 assert.equal(await verifySessionToken({token:signedForeign,secret}),null)
 assert.equal(await verifySessionToken({token:'x'.repeat(5000),secret}),null)
})
test("connexion persistée, erreurs génériques et données publiques sans empreinte",async()=>{
 const f=await fixture(),principal=await login({store:f.store,email:' FIXTURE@example.invalid ',password,ip:'synthetic',secret})
 assert.equal(principal.user.id,'00001');assert.equal(f.rows.AUTH_TENTATIVES[0].resultat,'SUCCES')
 assert.equal(f.rows.JOURNAL_OPERATIONS.length,1);assert.ok(f.rows.USERS[0].derniere_connexion)
 assert.ok(!JSON.stringify(publicUser(principal)).includes('scrypt'))
 assert.ok(!JSON.stringify(f.rows.AUTH_TENTATIVES).includes('fixture@example.invalid'))
 await assert.rejects(login({store:f.store,email:'fixture@example.invalid',password:'incorrect',ip:'synthetic',secret}),rejected('CREDENTIALS'))
 await assert.rejects(login({store:f.store,email:'unknown@example.invalid',password:'incorrect',ip:'synthetic',secret}),rejected('CREDENTIALS'))
 assert.equal(f.rows.AUTH_TENTATIVES.length,3)
})
test("blocage des dix échecs persistant après changement d'instance",async()=>{
 const f=await fixture()
 await assert.rejects(login({store:f.store,email:'fixture@example.invalid',password:'incorrect',ip:'a',secret}),rejected('CREDENTIALS'))
 const first=f.rows.AUTH_TENTATIVES[0]
 f.rows.AUTH_TENTATIVES=Array.from({length:10},(_,i)=>({...first,id_tentative:'T'+i,request_id:'R'+i}))
 await assert.rejects(login({store:f.store,email:'fixture@example.invalid',password,ip:'different-ip',secret}),rejected('LIMIT'))
 assert.equal(f.rows.AUTH_TENTATIVES.at(-1)?.resultat,'REFUS_BLOCAGE_TEMPORAIRE')
})
test("compte inactif, session révoquée et source indisponible refusés",async()=>{
 const f=await fixture(),token=await createSessionToken({idUser:'00001',sessionVersion:1,secret})
 assert.equal((await authenticate(f.store,token,secret)).user.id,'00001')
 f.rows.USERS[0].statut='INACTIF';await assert.rejects(authenticate(f.store,token,secret),rejected('SESSION'))
 f.rows.USERS[0].statut='ACTIF';f.rows.USERS[0].session_version='2';await assert.rejects(authenticate(f.store,token,secret),rejected('SESSION'))
 f.setFailure(true);await assert.rejects(authenticate(f.store,token,secret),rejected('UNAVAILABLE'))
 await assert.rejects(authenticate(f.store,undefined,secret),rejected('SESSION'))
})
test("activation, changement de mot de passe et révocation des anciennes sessions",async()=>{
 const f=await fixture();f.rows.USERS[0].doit_changer_mot_de_passe='TRUE';f.rows.USERS[0].date_expiration_acces_temporaire=new Date(Date.now()+3600000).toISOString()
 const token=await createSessionToken({idUser:'00001',sessionVersion:1,secret}),principal=await authenticate(f.store,token,secret)
 assert.equal(can(principal,['AUT-SPT']),false)
 const user=await changePassword({store:f.store,principal,current:password,password:'Nouveau-Fixture-2026!'})
 assert.equal(user.mustChangePassword,false);assert.equal(user.version,2)
 assert.equal(await verifyPassword('Nouveau-Fixture-2026!',f.rows.USERS[0].password_hash),true)
 await assert.rejects(authenticate(f.store,token,secret),rejected('SESSION'))
 const next=await authenticate(f.store,await createSessionToken({idUser:'00001',sessionVersion:2,secret}),secret)
 assert.equal(can(next,['AUT-SPT']),true)
})
test("accès temporaire expiré ou absent, doublons d'email : refus fermé",async()=>{
 const f=await fixture(),token=await createSessionToken({idUser:'00001',sessionVersion:1,secret})
 f.rows.USERS[0].doit_changer_mot_de_passe='TRUE';await assert.rejects(authenticate(f.store,token,secret),rejected('SESSION'))
 f.rows.USERS[0].date_expiration_acces_temporaire=new Date(Date.now()-1000).toISOString();await assert.rejects(authenticate(f.store,token,secret),rejected('SESSION'))
 f.rows.USERS.push({...f.rows.USERS[0],id_user:'00002'});await assert.rejects(directory(f.store))
})
test("droits explicites, échéances, profil VIEWER et routes inconnues",async()=>{
 const f=await fixture(),d=await directory(f.store),principal:Principal={user:d.users[0],grants:d.grants}
 assert.equal(can(principal,['AUT-SPT'],'READ'),true);assert.equal(can(principal,['AUT-ADM']),false)
 principal.user.type='VIEWER';assert.equal(can(principal,['AUT-SPT'],'WRITE'),false)
 principal.grants[0].end='2001-01-01';assert.equal(can(principal,['AUT-SPT']),false)
 principal.user.superAdmin=true;assert.equal(can(principal,['AUT-ADM']),true)
 principal.user.mustChangePassword=true;assert.equal(can(principal,['AUT-ADM']),false)
 assert.deepEqual(routeBlocks('/api/febadco/actors/athletes/0001'),['AUT-SPT'])
 assert.equal(routeBlocks('/api/arbitrary'),null)
})
test("pas de succès de connexion si la persistance échoue",async()=>{
 const f=await fixture();f.store.append=async()=>{throw new Error('synthetic-write-failure')}
 await assert.rejects(login({store:f.store,email:'fixture@example.invalid',password,ip:'synthetic',secret}),rejected('UNAVAILABLE'))
 assert.equal(f.rows.USERS[0].derniere_connexion,'')
})
test("premier super-admin : accès temporaire, persistance et relance refusée",async()=>{
 const f=await fixture();f.rows.USERS=[];f.rows.USER_AUTORISATIONS=[]
 const prepared=await prepareFirstAdmin(f.store,'Compte synthétique','bootstrap@example.invalid')
 assert.equal(prepared.row.est_super_admin,'TRUE');assert.equal(prepared.row.doit_changer_mot_de_passe,'TRUE')
 await commitFirstAdmin(f.store,prepared)
 assert.equal(f.rows.USERS.length,1);assert.equal(f.rows.JOURNAL_OPERATIONS.length,1)
 await assert.rejects(prepareFirstAdmin(f.store,'Compte synthétique','second@example.invalid'))
})
test("CSRF et limite de taille JSON indépendants du proxy",async()=>{
 assert.equal(isMutationOriginAllowed(new Request('http://localhost:3006/api/auth/login',{method:'POST',headers:{host:'localhost:3006',origin:'http://localhost:3006'}})),true)
 assert.equal(isMutationOriginAllowed(new Request('http://localhost:3006/api/auth/login',{method:'POST',headers:{host:'localhost:3006',origin:'https://other.invalid'}})),false)
 assert.equal(isMutationOriginAllowed(new Request('http://localhost:3006/api/auth/login',{method:'POST'})),false)
 await assert.rejects(readAuthJson(new Request('http://localhost/test',{method:'POST',body:'x'.repeat(9000)})))
 assert.deepEqual(await readAuthJson(new Request('http://localhost/test',{method:'POST',body:'{"email":"test"}'})),{email:'test'})
})
test("contrat public de connexion harmonisé : validation, erreurs, Retry-After et destinations",async()=>{
 assert.deepEqual(validateLoginFields("",""),{email:LOGIN_MESSAGES.emailRequired,password:LOGIN_MESSAGES.passwordRequired})
 assert.deepEqual(validateLoginFields("invalide","   "),{email:LOGIN_MESSAGES.emailInvalid})
 assert.deepEqual(validateLoginFields("user@example.invalid","   "),{})
 assert.deepEqual(validateLoginFields("user@example.invalid","x".repeat(257)),{password:LOGIN_MESSAGES.passwordTooLong})
 assert.deepEqual(loginResponseFailure(401,{error:"secret"},null),{failure:{kind:"credentials"},fields:{}})
 assert.deepEqual(loginResponseFailure(403,{error:"origin-secret"},null),{failure:{kind:"service"},fields:{}})
 assert.deepEqual(loginResponseFailure(503,{error:"sheets-quota"},null),{failure:{kind:"service"},fields:{}})
 assert.deepEqual(loginResponseFailure(400,{fields:{email:LOGIN_MESSAGES.emailInvalid,password:"texte-arbitraire"}},null),{failure:{kind:"validation"},fields:{email:LOGIN_MESSAGES.emailInvalid}})
 const now=Date.UTC(2026,11,9,10,0,0)
 const rateWithHeader=loginResponseFailure(429,{}, "120", now)
 assert.equal(rateWithHeader.failure.kind,"rate")
 assert.equal(rateWithHeader.failure.retryAt,now+120000)
 assert.match(formatLoginFailureMessage(rateWithHeader.failure),/Nouvelle tentative possible à/)
 const rateWithoutHeader=loginResponseFailure(429,{},null,now)
 assert.equal(rateWithoutHeader.failure.retryAt,undefined)
 assert.equal(formatLoginFailureMessage(rateWithoutHeader.failure),LOGIN_MESSAGES.rate)
 assert.equal(normalizeLoginDestination("/"),"/")
 assert.equal(normalizeLoginDestination("/activation"),"/activation")
 assert.equal(normalizeLoginDestination("/acces-refuse"),"/acces-refuse")
 assert.equal(normalizeLoginDestination("https://evil.invalid"),null)
 assert.equal(normalizeLoginDestination("//evil.invalid"),null)
 assert.equal(normalizeLoginDestination("/athletes"),null)
 const f=await fixture(),at=new Date("2026-12-09T10:20:00.000Z")
 await assert.rejects(login({store:f.store,email:'fixture@example.invalid',password:'incorrect',ip:'a',secret,now:new Date("2026-12-09T10:00:00.000Z")}),rejected('CREDENTIALS'))
 const first=f.rows.AUTH_TENTATIVES[0]
 f.rows.AUTH_TENTATIVES=Array.from({length:10},(_,i)=>({...first,id_tentative:'T'+i,request_id:'R'+i}))
 await assert.rejects(
  login({store:f.store,email:'fixture@example.invalid',password,ip:'b',secret,now:at}),
  (error:unknown)=>error instanceof AuthFailure&&error.code==='LIMIT'&&error.retryAfterSeconds===600,
 )
})
