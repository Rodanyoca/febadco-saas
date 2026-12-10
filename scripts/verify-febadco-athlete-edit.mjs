/* eslint-env node */
/* global document, window, innerWidth */
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {athleteEditFixture} from '../tests/helpers/febadco-athlete-edit.ts'
import {athleteEditorGet,athleteEditorPatch} from '../lib/febadco/athlete-edit-http.ts'
import {loadActorPageData} from '../lib/febadco/actor-page-data.ts'
import {AuthFailure} from '../lib/febadco/auth/service.ts'
const {buildSync}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const source=`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{FebadcoActorForm}from'./components/actors/febadco-actor-form';import{selectAthleteEditor}from'./lib/febadco/athlete-edit-fields';const actor={id:'000001',name:'Athlète test',sex:'Masculin',status:'Actif',birth:'2000-01-01',affiliation:'2026-01-01',bwf:'000012',nationality:'RDC',qualification:'',leagueId:'01',leagueName:'Ligue test'};function App(){const[open,setOpen]=useState(false);return <><button id="trigger" onClick={()=>setOpen(true)}>Modifier l’athlète</button>{open&&<FebadcoActorForm kind="athletes" actor={actor} editorData={selectAthleteEditor(window.syntheticEditor,actor.id)} canEdit onSaved={()=>{window.syntheticSaved=(window.syntheticSaved||0)+1;setOpen(false)}} contact={{id:actor.id,data:{},error:''}} onClose={()=>setOpen(false)} onRestoreFocus={()=>document.getElementById('trigger').focus()}/>}</>}createRoot(document.getElementById('root')).render(<App/>);`
const js=buildSync({stdin:{contents:source,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},tsconfig:'tsconfig.json'}).outputFiles[0].text
const css=fs.readdirSync('.next/static',{recursive:true}).filter(file=>file.endsWith('.css')).map(file=>fs.readFileSync('.next/static/'+file,'utf8')).join('\n')
const browser=await chromium.launch()
const results=[]
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 const page=await browser.newPage({viewport,hasTouch:viewport.width<600,isMobile:viewport.width<600}),f=athleteEditFixture(),errors=[]
 let patches=0,gets=0,authorized=true
 const activate=locator=>viewport.width<600?locator.tap():locator.click()
 const deps={authorize:async()=>{if(!authorized)throw new AuthFailure('FORBIDDEN',403);return {id:'SYNTHETIC-ADMIN'}},store:()=>f.store}
 page.on('pageerror',error=>errors.push(error.message))
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.pathname.includes('/api/febadco/actors/athletes/')){
   if(route.request().method()==='GET')gets++
   const response=route.request().method()==='PATCH'?(patches++,await athleteEditorPatch(new Request(url,{method:'PATCH',headers:{Origin:url.origin,Host:url.host,'Content-Type':'application/json'},body:route.request().postData()}),'000001',deps)):await athleteEditorGet('000001',deps)
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()}).catch(()=>{})
  }
  if(url.pathname==='/edit.js')return route.fulfill({contentType:'application/javascript',body:js})
  return route.fulfill({contentType:'text/html',body:`<html lang="fr" class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>window.syntheticEditor=${JSON.stringify((await loadActorPageData("athletes",f.store.read,true)).editors)}</script><script src="/edit.js"></script></body></html>`})
 })
 await page.goto('http://athlete-edit.test/')
 await activate(page.getByRole('button',{name:'Modifier l’athlète',exact:true}))
 await page.getByLabel('Nom complet',{exact:true}).waitFor()
 assert.equal(gets,0,'Ouvrir le formulaire ne doit effectuer aucune requete de chargement')
 assert.equal(await page.getByLabel('Nom complet',{exact:true}).getAttribute('readonly'),null,'La modification doit permettre de saisir le nom de l’athlète')
 assert.equal(await page.getByLabel('Licence fédérale',{exact:true}).inputValue(),'000001')
 assert.equal(await page.getByLabel('Licence fédérale',{exact:true}).getAttribute('readonly'),'')
 assert.equal(await page.getByLabel('Date d’affiliation',{exact:true}).inputValue(),'01/01/2026')
 assert.equal(await page.getByRole('button',{name:'Enregistrer',exact:true}).isDisabled(),true)
 assert.equal(await page.getByLabel('Observations',{exact:true}).count(),0)
 assert.equal(await page.getByLabel('Fédération',{exact:true}).count(),0)
 await page.getByLabel('Nom complet',{exact:true}).fill('Athlète modifié')
 await page.getByLabel('Téléphone',{exact:true}).fill('000000999')
 await page.getByLabel('Date de naissance',{exact:true}).fill('29022000')
 assert.equal(await page.getByLabel('Date de naissance',{exact:true}).inputValue(),'29/02/2000')
 await page.waitForFunction(()=>document.querySelector('[role=dialog]')?.getAttribute('data-state')==='open')
 await page.getByRole('combobox',{name:'Sexe',exact:true}).focus()
 await page.keyboard.press('ArrowDown');await activate(page.getByRole('option',{name:'Féminin',exact:true}))
 fs.mkdirSync('docs/performance/athlete-edit',{recursive:true})
 await page.screenshot({path:`docs/performance/athlete-edit/editor-${viewport.width}.png`,fullPage:false,animations:'disabled'})
 await page.getByRole('dialog').locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit()})
 await page.waitForFunction(()=>window.syntheticSaved===1)
 await page.evaluate(editor=>{window.syntheticEditor=editor},(await loadActorPageData('athletes',f.store.read,true)).editors)
 assert.equal(patches,1);assert.equal(f.data.ATHLETES[2][3],'Athlète modifié');assert.equal(f.data.ATHLETES[2][7],'000000999')
 assert.equal(f.data.ATHLETES[2][2],'000001');assert.equal(f.data.ATHLETES[2][1],'01/01/2026');assert.equal(f.data.ATHLETES[2][0],'PRIVATE-PASSPORT')
 await activate(page.getByRole('button',{name:'Modifier l’athlète',exact:true}))
 await page.getByLabel('Nom complet',{exact:true}).waitFor()
 assert.equal(await page.getByLabel('Nom complet',{exact:true}).inputValue(),'Athlète modifié')
 f.data.ATHLETES[2][14]='Adresse concurrente'
 await page.getByLabel('Nom complet',{exact:true}).fill('Ne pas écraser')
 await activate(page.getByRole('button',{name:'Enregistrer',exact:true}))
 await page.getByText(/Cette fiche a été modifiée/).waitFor()
 assert.equal(await page.getByLabel('Nom complet',{exact:true}).inputValue(),'Ne pas écraser');assert.equal(f.writes.length,1)
 await activate(page.getByRole('button',{name:'Recharger les données',exact:true}))
 await page.getByRole('alertdialog').waitFor();await activate(page.getByRole('button',{name:'Continuer la modification',exact:true}))
 assert.equal(await page.getByLabel('Nom complet',{exact:true}).inputValue(),'Ne pas écraser')
 await activate(page.getByRole('button',{name:'Recharger les données',exact:true}));await activate(page.getByRole('button',{name:'Abandonner',exact:true}))
 await page.waitForFunction(()=>document.getElementById('athlete-edit-nom_complet')?.value==='Athlète modifié')
 await page.getByLabel('Date de naissance',{exact:true}).fill('31022000')
 await activate(page.getByRole('button',{name:'Enregistrer',exact:true}))
 await page.getByText('Saisissez une date calendaire valide (JJ/MM/AAAA).',{exact:true}).waitFor()
 assert.equal(f.writes.length,1)
 await page.getByLabel('Date de naissance',{exact:true}).fill('29022000')
 await page.getByLabel('Téléphone',{exact:true}).fill('00000444');f.dropWrites(true)
 await activate(page.getByRole('button',{name:'Enregistrer',exact:true}))
 await page.getByText(/Enregistrement non confirmé/).waitFor()
 assert.equal(await page.getByLabel('Téléphone',{exact:true}).inputValue(),'00000444')
 f.dropWrites(false)
 await activate(page.getByRole('button',{name:'Enregistrer',exact:true}));await page.waitForFunction(()=>window.syntheticSaved===2)
 assert.equal(f.data.ATHLETES[2][7],'00000444')
 await page.evaluate(editor=>{window.syntheticEditor=editor},(await loadActorPageData('athletes',f.store.read,true)).editors)
 await activate(page.getByRole('button',{name:'Modifier l’athlète',exact:true}));await page.getByLabel('Nom complet',{exact:true}).fill('Abandonné')
 await page.keyboard.press('Escape');await page.getByRole('alertdialog').waitFor()
 await activate(page.getByRole('button',{name:'Continuer la modification',exact:true}))
 await page.waitForFunction(()=>document.activeElement?.id==='athlete-edit-nom_complet')
 await page.keyboard.press('Escape');await activate(page.getByRole('button',{name:'Abandonner',exact:true}))
 await page.waitForFunction(()=>document.activeElement?.id==='trigger')
 assert.equal(f.data.ATHLETES[2][3],'Athlète modifié')
 authorized=false
 await activate(page.getByRole('button',{name:'Modifier l’athlète',exact:true}))
 await page.getByLabel('Nom complet',{exact:true}).fill('Refuse')
 await activate(page.getByRole('button',{name:'Enregistrer',exact:true}))
 await page.getByText('Votre compte n’est pas autorisé à modifier les athlètes.',{exact:true}).waitFor()
 assert.equal(f.data.ATHLETES[2][3],'Athlète modifié')
 await activate(page.getByRole('button',{name:'Annuler',exact:true}))
 await activate(page.getByRole('button',{name:'Abandonner',exact:true}))
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 assert.deepEqual(errors,[])
 results.push({width:viewport.width,editable:true,noRequestOnOpen:true,fieldsPersistedAndReloaded:true,stableId:true,noPrivateFieldRead:true,doubleSubmitPrevented:true,compactDate:true,conflictPreservesInput:true,failedPersistenceNotSuccessful:true,cancelAndEscape:true,focusRestored:true,writePermissionRequired:true,overflow:false,errors:0})
 await page.close()
 }
 fs.writeFileSync('docs/performance/athlete-edit/checks.json',JSON.stringify(results,null,2)+'\n')
 console.log(JSON.stringify(results))
}finally{await browser.close()}
