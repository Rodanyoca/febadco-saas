/* eslint-env node */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { athleteEditFixture } from '../tests/helpers/febadco-athlete-edit.ts'
import { loadActors, resolveActorLeagues } from '../lib/febadco/actors-domain.ts'
import { loadAthleteEditors } from '../lib/febadco/athlete-edit.ts'

const rows = 2000
function fixture() {
 const f = athleteEditFixture(), original = [...f.data.ATHLETES[2]]
 f.data.ATHLETES = [f.data.ATHLETES[0], ...Array.from({length:rows},(_,i)=>{const row=[...original];row[2]=String(i+1).padStart(8,'0');row[3]=`Athlete synthetique ${i}`;return row})]
 for(let i=0;i<30;i++)f.data.LIGUES.push([`Ligue synthetique ${i}`,`L${i}`])
 const counters={batches:0,cells:0,duplicateRanges:0},seen=new Set()
 async function read(book,ranges){
  counters.batches++
  for(const range of ranges){const key=book+range;if(seen.has(key))counters.duplicateRanges++;seen.add(key)}
  const result=await f.store.read(book,ranges)
  for(const matrix of Object.values(result))for(const row of matrix)counters.cells+=row.length
  return result
 }
 return {read,counters}
}
export async function legacy(read){
 const editors=await loadAthleteEditors({read,write:async()=>{throw new Error('READ_ONLY_AUDIT')}})
 const data=await loadActors('athletes',read)
 data.actors=await resolveActorLeagues(data.actors,ranges=>read('territoire',ranges))
 return {...data,editors}
}
const path='../lib/febadco/actor-page-data.ts'
const optimized=!process.argv.includes('--baseline')&&existsSync(new URL(path,import.meta.url))?await import(path):null
async function run(mode){
 const f=fixture(),cpu=process.cpuUsage(),start=performance.now()
 const data=mode==='optimized'?await optimized.loadActorPageData('athletes',f.read,true):await legacy(f.read)
 const mapped=process.cpuUsage(cpu),encoded=JSON.stringify(data),decoded=JSON.parse(encoded),usage=process.cpuUsage(cpu)
 assert.equal(decoded.actors.length,rows)
 return {data,stats:{cpuMs:(usage.user+usage.system)/1000,mappingCpuMs:(mapped.user+mapped.system)/1000,elapsedMs:performance.now()-start,...f.counters,serializedBytes:Buffer.byteLength(encoded)}}
}
await run('legacy');if(optimized)await run('optimized')
const samples=[],legacySamples=[]
for(let i=0;i<5;i++)for(const mode of optimized?(i%2?['optimized','legacy']:['legacy','optimized']):['legacy']){
 const r=await run(mode)
 if(mode==='optimized'||!optimized)samples.push(r.stats);else legacySamples.push(r.stats)
}
const last=await run(optimized?'optimized':'legacy'),label=optimized?'after':'before'
if(optimized){const f=fixture(),expected=await legacy(f.read);assert.deepEqual(last.data.actors,expected.actors);assert.deepEqual(optimized.expandAthleteEditors(last.data.editors),expected.editors)}
const median=values=>values.map(s=>s.cpuMs).sort((a,b)=>a-b)[Math.floor(values.length/2)]
const report={label,synthetic:true,rows,samples,legacySamples,medianCpuMs:median(samples),legacyMedianCpuMs:legacySamples.length?median(legacySamples):undefined,scope:'Alternating pairs, same process: page athletes editable, source projection, mapping, revisions, JSON encode/decode. JSON size is a proxy, not measured RSC traffic. No Google or auth; not total machine CPU.'}
mkdirSync('docs/performance/cpu-2026-12-10',{recursive:true})
writeFileSync(`docs/performance/cpu-2026-12-10/page-${label}.json`,JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report))
if(process.argv.includes('--budget'))assert.equal(last.stats.duplicateRanges,0,'The page must not reread identical source ranges within a request')
