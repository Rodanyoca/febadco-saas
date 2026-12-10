/* eslint-env node */
import {performance} from 'node:perf_hooks'
import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {compareLabels} from '../lib/sort-utils.ts'
const normalized=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr')
const actors=Array.from({length:20000},(_,i)=>({id:String(i).padStart(8,'0'),name:`${i%2?'Élodie':'André'} ${20000-i}`,bwf:`BWF-${i}`,sex:i%2?'F':'M',status:i%3?'ACTIF':'INACTIF',qualification:i%4?'A':'B'}))
const queries=Array.from({length:40},(_,i)=>['andre','elodie','BWF-12','0000','','absent'][i%6])
function legacy(query){return actors.filter(actor=>(!query.trim()||normalized(`${actor.id} ${actor.name} ${actor.bwf}`).includes(normalized(query.trim())))&&actor.status==='ACTIF').sort((a,b)=>compareLabels(a.name,b.name))}
const modulePath='../lib/febadco/actor-list.ts'
const optimized=existsSync(new URL(modulePath,import.meta.url))?await import(modulePath):null
let ordered
const preparationCpu=process.cpuUsage(),preparationStart=performance.now()
if(optimized)ordered=optimized.orderActorList(optimized.indexActorList(actors),'name-asc')
const preparationUsage=process.cpuUsage(preparationCpu),preparation={cpuMs:(preparationUsage.user+preparationUsage.system)/1000,elapsedMs:performance.now()-preparationStart}
const run=optimized?query=>optimized.filterActorList(ordered,{query,sex:'all',status:'ACTIF',qualification:'all'}):legacy
for(const query of queries.slice(0,6))if(optimized)assert.deepEqual(run(query),legacy(query))
for(const query of queries.slice(0,6))run(query)
function sample(work){
 const cpu=process.cpuUsage(),start=performance.now();let count=0
 for(const query of queries)count+=work(query).length
 const usage=process.cpuUsage(cpu)
 return {cpuMs:(usage.user+usage.system)/1000,elapsedMs:performance.now()-start,count}
}
const samples=[],legacySamples=[]
for(let i=0;i<5;i++)for(const mode of (optimized?(i%2?['optimized','legacy']:['legacy','optimized']):['legacy'])){
 const result=sample(mode==='optimized'?run:legacy)
 if(mode==='optimized'||!optimized)samples.push(result)
 else legacySamples.push(result)
}
const median=values=>values.map(s=>s.cpuMs).sort((a,b)=>a-b)[Math.floor(values.length/2)]
const label=optimized?'after':'before',report={label,synthetic:true,rows:actors.length,queries:queries.length,preparation,samples,legacySamples,medianCpuMs:median(samples),legacyMedianCpuMs:legacySamples.length?median(legacySamples):undefined,limitations:'Pure list filtering workload, not total application CPU; initialization measured separately. Alternating legacy/optimized pairs in after mode. No Google calls or personal data.'}
mkdirSync('docs/performance/cpu-2026-12-09',{recursive:true})
writeFileSync(`docs/performance/cpu-2026-12-09/filters-${label}.json`,JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report))
