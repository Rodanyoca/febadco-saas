import test from "node:test"
import assert from "node:assert/strict"
// @ts-expect-error Explicit extension required by the Node test runner.
import {createCredentialClient} from "./credential-client.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {indexActorList,orderActorList,filterActorList} from "./actor-list.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import {compareLabels} from "../sort-utils.ts"
import type {Actor} from "./actors-domain.ts"

test("client Google réutilisé, concurrence et changement de compte isolés", async()=>{
  let config={email:"test@example.invalid",privateKey:"synthetic"},calls=0
  const get=createCredentialClient(()=>config,async value=>{calls++;return {email:value.email}})
  const [a,b]=await Promise.all([get(),get()])
  assert.equal(a,b);assert.equal(await get(),a);assert.equal(calls,1)
  config={...config,privateKey:"rotated"};assert.notEqual(await get(),a);assert.equal(calls,2)
  config={...config,email:"other@example.invalid"};assert.equal((await get()).email,config.email);assert.equal(calls,3)
})

test("initialisation échouée réessayable, ancienne panne sans effacer le nouveau client",async()=>{
  let rejectOld:(error:Error)=>void=()=>{},config={email:"a",privateKey:"synthetic"},calls=0
  const get=createCredentialClient(()=>config,async()=>{calls++;if(calls===1)return new Promise<string>((_,reject)=>{rejectOld=reject});return "ready"})
  const old=get();await Promise.resolve()
  config={...config,email:"b"};assert.equal(await get(),"ready")
  rejectOld(new Error("synthetic failure"));await assert.rejects(old)
  assert.equal(await get(),"ready");assert.equal(calls,2)
  let attempts=0
  const retry=createCredentialClient(()=>config,async()=>{if(++attempts===1)throw new Error("failure");return 1})
  await assert.rejects(retry());assert.equal(await retry(),1)
})

test("filtres et tris équivalents : accents, égalités, zéros, vides et combinaisons",()=>{
  const actors:Actor[]=Array.from({length:80},(_,i)=>({id:String(i).padStart(4,"0"),name:["Élodie","Andre","André"," "][i%4],bwf:i%2?`BWF-${i}`:"",sex:i%2?"F":"M",status:i%3?"ACTIF":"INACTIF",qualification:i%5?"A":"",affiliation:"",nationality:"",birth:""}))
  const index=indexActorList(actors),original=JSON.stringify(actors)
  const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr")
  for(const sort of ["name-asc","name-desc","id-asc","id-desc"]){
    const ordered=orderActorList(index,sort)
    for(const query of ["","éLo","andre"," 0001 ","BWF-3","absent"])for(const sex of ["all","F"])for(const status of ["all","ACTIF"])for(const qualification of ["all","A"]){
      const expected=actors.filter(actor=>(!query.trim()||normalize(`${actor.id} ${actor.name} ${actor.bwf}`).includes(normalize(query.trim())))&&(sex==="all"||actor.sex===sex)&&(status==="all"||actor.status===status)&&(qualification==="all"||actor.qualification===qualification)).sort((a,b)=>compareLabels(sort.startsWith("id")?a.id:a.name,sort.startsWith("id")?b.id:b.name)*(sort.endsWith("desc")?-1:1))
      assert.deepEqual(filterActorList(ordered,{query,sex,status,qualification}),expected)
    }
  }
  assert.equal(JSON.stringify(actors),original)
  assert.deepEqual(index.choices.sex,["F","M"])
  assert.deepEqual(indexActorList([]),{entries:[],choices:{sex:[],status:[],qualification:[]}})
})
