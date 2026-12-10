/* eslint-env node */
/* global document, window, innerWidth */
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { athleteEditFixture } from '../tests/helpers/febadco-athlete-edit.ts'
import { loadActorPageData } from '../lib/febadco/actor-page-data.ts'
import { loadActorContact } from '../lib/febadco/actors-domain.ts'
import { athleteEditorPatch } from '../lib/febadco/athlete-edit-http.ts'
const {build}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const source=`import React from 'react';import{createRoot}from'react-dom/client';import{AppRouterContext}from'next/dist/shared/lib/app-router-context.shared-runtime';import{PathnameContext}from'next/dist/shared/lib/hooks-client-context.shared-runtime';import{SessionProvider}from'./components/auth/session-context';import{DashboardLayout}from'./components/dashboard/dashboard-layout';import{FebadcoActorsClient}from'./components/actors/febadco-actors-client';const user={id:'TEST',name:'Compte synthetique',email:'test@example.invalid',type:'ADMIN',readBlocks:['AUT-SPT'],superAdmin:false,mustChangePassword:false};createRoot(document.getElementById('root')).render(<AppRouterContext.Provider value={{refresh(){window.refreshCount=(window.refreshCount||0)+1}}}><PathnameContext.Provider value="/athletes"><SessionProvider user={user}><DashboardLayout><FebadcoActorsClient kind="athletes" actors={window.pageData.actors} athleteEditors={window.pageData.editors}/></DashboardLayout></SessionProvider></PathnameContext.Provider></AppRouterContext.Provider>);`
// Inspect the exact prefetch prop passed by Sidebar, without running a Next server.
const linkPlugin={name:'inspect-prefetch',setup(build){build.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}));build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`import React from 'react';export default function Link({prefetch,children,...props}){return <a {...props} data-test-prefetch={String(prefetch)}>{children}</a>}`,loader:'tsx',resolveDir:process.cwd()}))}}
const js=(await build({stdin:{contents:source,loader:'tsx',resolveDir:process.cwd()},plugins:[linkPlugin],bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},tsconfig:'tsconfig.json'})).outputFiles[0].text
function loadCss(){for(const dir of ['.next/static','.next/dev/static']){if(!fs.existsSync(dir))continue;const files=fs.readdirSync(dir,{recursive:true}).map(String).filter(file=>file.endsWith('.css')&&!file.includes('login'));if(files.length)return files.map(file=>fs.readFileSync(`${dir}/${file}`,'utf8')).join('\n')}return ''}
const css=loadCss()
const browser=await chromium.launch(),results=[]
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const f=athleteEditFixture();f.data.LIGUES[0].push('pseudo_ligue');f.data.LIGUES[1].push('LTEST')
  const data=await loadActorPageData('athletes',f.store.read,true),page=await browser.newPage({viewport}),errors=[]
  let gets=0,patches=0
  page.on('pageerror',error=>{errors.push(error.message);console.log('Fixture browser error:',error.message)})
  await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url())
   if(url.pathname==='/fixture.js')return route.fulfill({contentType:'application/javascript',body:js})
   if(decodeURIComponent(url.pathname)==='/Image 1.png')return route.fulfill({contentType:'image/png',body:fs.readFileSync('public/Image 1.png')})
   if(url.pathname.startsWith('/api/febadco/actors/')){
    if(request.method()==='GET'){gets++;return route.fulfill({json:{contact:await loadActorContact('athletes','000001',f.store.read)}})}
    patches++;const response=await athleteEditorPatch(new Request(url,{method:'PATCH',headers:{Origin:url.origin,Host:url.host,'Content-Type':'application/json'},body:request.postData()}),'000001',{authorize:async()=>({id:'TEST'}),store:()=>f.store})
    return route.fulfill({status:response.status,body:await response.text(),headers:Object.fromEntries(response.headers)})
   }
   if(url.pathname==='/athletes')return route.fulfill({contentType:'text/html',body:`<html lang="fr" class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>window.pageData=${JSON.stringify(data)}</script><script src="/fixture.js"></script></body></html>`})
   return route.abort()
  })
  await page.goto('http://cpu-fixture.test/athletes')
  await page.getByText(/LTEST/).filter({visible:true}).first().waitFor({timeout:10000})
  assert.equal(gets,0)
  const flags=await page.locator('aside a[data-test-prefetch]').evaluateAll(links=>links.map(link=>link.getAttribute('data-test-prefetch')))
  assert.ok(flags.length>0&&flags.every(flag=>flag==='false'))
  await page.getByRole('button',{name:'Modifier Athlète test',exact:true}).filter({visible:true}).click()
  await page.getByLabel('Nom complet',{exact:true}).waitFor();assert.equal(gets,0)
  assert.equal(await page.getByLabel('Nom complet',{exact:true}).inputValue(),'Athlète test')
  assert.equal(await page.getByLabel('Fédération',{exact:true}).count(),0)
  assert.equal(await page.getByRole('combobox',{name:'Ligue de rattachement',exact:true}).textContent(),'Ligue test')
  await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'})
  await page.getByRole('button',{name:'Voir Athlète test',exact:true}).filter({visible:true}).click()
  await page.getByText('test@example.invalid',{exact:true}).waitFor();assert.equal(gets,0)
  await page.getByRole('region',{name:'Rattachement fédéral',exact:true}).getByText('Ligue test',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Modifier l’athlète',exact:true}).click()
  await page.getByLabel('Téléphone',{exact:true}).fill('00000999');assert.equal(gets,0)
  await page.getByRole('button',{name:'Enregistrer',exact:true}).click()
  await page.waitForFunction(()=>window.refreshCount===1)
  await page.getByText('00000999',{exact:true}).waitFor()
  assert.equal(patches,1);assert.equal(f.data.ATHLETES[2][7],'00000999');assert.equal(f.data.ATHLETES[2][2],'000001')
  // Deuxième modification consécutive immédiate sans recharger la page ni subir de conflit 409
  await page.getByRole('button',{name:'Modifier l’athlète',exact:true}).click()
  assert.equal(await page.getByLabel('Téléphone',{exact:true}).inputValue(),'00000999')
  await page.getByLabel('Nom complet',{exact:true}).fill('Athlète édité deux fois')
  await page.getByRole('button',{name:'Enregistrer',exact:true}).click()
  await page.waitForFunction(()=>window.refreshCount===2)
  await page.getByRole('heading',{name:'Athlète édité deux fois',exact:true}).waitFor()
  assert.equal(patches,2);assert.equal(gets,0);assert.equal(f.data.ATHLETES[2][3],'Athlète édité deux fois')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.deepEqual(errors,[])
  results.push({width:viewport.width,compactPropsInRealList:true,noRequestOpeningEditor:true,noRequestOpeningPreloadedDetail:true,defaultPrefetchDisabled:true,pseudoInListFullNameInDetail:true,saveConfirmed:true,localDetailUpdated:true,stableId:true,overflow:false,errors:0})
  await page.close()
 }
 fs.writeFileSync('docs/performance/cpu-2026-12-10/interactions.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results))
}finally{await browser.close()}
