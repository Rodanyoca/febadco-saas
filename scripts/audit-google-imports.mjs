/* eslint-env node */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

if(process.argv.includes('--source-budget')){
 const files=['lib/google-document-file.ts','lib/google-actor-avatar.ts','lib/google-club-logo.ts']
 const rootImports=files.filter(file=>/from\s+["']googleapis["']/.test(readFileSync(file,'utf8')))
 console.log(JSON.stringify({rootImports:rootImports.length,checkedFiles:files.length}))
 assert.equal(rootImports.length,0,'File services must load Drive only, not the complete Google API catalogue')
 process.exit(0)
}

const child = `const {performance}=require('node:perf_hooks');const baseline=process.cpuUsage(),start=performance.now();const api=require(process.argv[1]);const client=process.argv[2]==='root'?api.google.drive({version:'v3'}):api.drive({version:'v3'});if(typeof client.files.get!=='function'||typeof client.files.create!=='function')throw new Error('DRIVE_CONTRACT');const usage=process.cpuUsage(baseline);console.log(JSON.stringify({cpuMs:(usage.user+usage.system)/1000,elapsedMs:performance.now()-start,rssBytes:process.memoryUsage().rss,heapBytes:process.memoryUsage().heapUsed,modules:Object.keys(require.cache).length,contract:true}));`
const samples={root:[],drive:[]}
for(let i=0;i<3;i++)for(const mode of i%2?['drive','root']:['root','drive']){
 const result=spawnSync(process.execPath,['--max-old-space-size=1024','-e',child,mode==='root'?'googleapis':'googleapis/build/src/apis/drive/index.js',mode],{encoding:'utf8',timeout:60000,windowsHide:true})
 assert.equal(result.status,0,'Cold import probe must succeed: '+result.stderr.slice(0,300))
 samples[mode].push(JSON.parse(result.stdout))
}
const median=(values,key)=>values.map(value=>value[key]).sort((a,b)=>a-b)[1]
const report={synthetic:false,networkCalls:0,coldIsolatedProcesses:true,pairs:3,samples,medians:Object.fromEntries(Object.entries(samples).map(([mode,values])=>[mode,{cpuMs:median(values,'cpuMs'),rssBytes:median(values,'rssBytes'),heapBytes:median(values,'heapBytes'),modules:median(values,'modules')}])),scope:'Actual installed Google package, cold process imports and Drive v3 constructor only. No credentials, API calls or mutations. Does not measure total app CPU or TypeScript/build.'}
mkdirSync('docs/performance/cpu-global-2026-12-10',{recursive:true})
writeFileSync('docs/performance/cpu-global-2026-12-10/google-imports.json',JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report))
if(process.argv.includes('--budget'))assert.ok(report.medians.drive.modules<report.medians.root.modules/2,'Drive-only path must avoid loading the complete Google API catalogue')
