/* eslint-env node */
/* global document, innerWidth */
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const {buildSync}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const source=`import React from 'react';import{AppRouterContext}from'next/dist/shared/lib/app-router-context.shared-runtime';import{createRoot}from'react-dom/client';import{TerritoryClient}from'./components/territory/territory-client';const row=(id,name,parentId='',parentName='',leagueName='')=>({id,name,parentId,parentName,leagueName,provinceName:'KINSHASA',responsiblePeople:id==='11'?[{id:'R001',role:'Président',name:'Responsable test',phone:'000000',email:'test@example.invalid'}]:[],shortName:'TEST',email:'',status:'ACTIF',issues:[],fields:{id_ligue:id,nom_ligue:name,pseudo_ligue:'TEST',email_ligue:'',id_province:'001',statut:'ACTIF',observations:''}});const data={anomalies:0,provinceSource:'ready',responsibleSource:'ready',records:{ligues:Array.from({length:32},(_,i)=>row(String(i+1).padStart(2,'0'),'Ligue test '+String(i+1).padStart(2,'0'))),ententes:[{...row('01001','Entente test','01','Ligue test 01','Ligue test 01'),fields:{id_entente:'01001',nom_entente:'Entente test',code_entente:'001',pseudo_entente:'ET',id_ligue:'01',id_ville:'001',email_entente:'',statut:'ACTIF',observations:''}}],clubs:[{...row('00001','Club test','01001','Entente test','Ligue test 01'),fields:{id_club:'00001',nom_club:'Club test',id_entente:'01001',id_ligue:'01',id_ville:'001',id_categorie:'',id_sexe:'',date_affiliation:'2026-12-08',statut:'ACTIF',observations:''}}]}};const kind=location.pathname.split('/').pop();createRoot(document.getElementById('root')).render(<AppRouterContext.Provider value={{refresh(){}}}><TerritoryClient kind={kind} data={data}/></AppRouterContext.Provider>);`
const js=buildSync({stdin:{contents:source,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},tsconfig:'tsconfig.json'}).outputFiles[0].text
const cssDir='.next/static'
const css=fs.readdirSync(cssDir,{recursive:true}).filter(file=>file.endsWith('.css')).map(file=>fs.readFileSync(path.join(cssDir,file),'utf8')).join('\n')
const browser=await chromium.launch()
const results=[]
fs.mkdirSync('docs/performance/territory',{recursive:true})
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport}),errors=[];let apiCalls=0
  page.on('pageerror',error=>{errors.push(error.message);console.error('Erreur du montage synthétique : '+error.message)})
  await page.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.pathname.includes('/api/')){apiCalls++;return route.fulfill({status:409,json:{error:'Écritures verrouillées'}})}
   if(url.pathname==='/territory.js')return route.fulfill({contentType:'application/javascript',body:js})
   if(url.hostname==='territory.test')return route.fulfill({contentType:'text/html',body:`<html lang="fr" class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><main class="p-4"><div id="root"></div></main><script src="/territory.js"></script></body></html>`})
   return route.abort()
  })
  for(const kind of ['ligues','ententes','clubs']){
   await page.goto('http://territory.test/'+kind)
   await page.getByRole('heading',{name:kind[0].toUpperCase()+kind.slice(1),exact:true}).waitFor()
   if(kind==='ligues'){
    await page.getByRole('searchbox').fill('KINSHASA')
    await page.getByRole('combobox',{name:'Province',exact:true}).click()
    await page.getByRole('option',{name:'KINSHASA',exact:true}).click()
    assert.ok(await page.getByText('KINSHASA',{exact:true}).count()>0)
    assert.equal(await page.getByText('Province (code)',{exact:true}).count(),0)
   }
   await page.getByRole('searchbox').fill('ABSENT')
   await page.getByText('Aucune donnée trouvée',{exact:true}).filter({visible:true}).waitFor()
   await page.getByRole('searchbox').fill('')
   await page.getByRole('button',{name:'Consulter le formulaire de création',exact:true}).click()
   const dialog=page.getByRole('dialog')
   assert.equal(await dialog.getByRole('button',{name:'Enregistrer',exact:true}).isDisabled(),true)
   if(kind==='clubs'){
    await dialog.getByLabel('Date d’affiliation',{exact:true}).fill('31022026')
   }
   if(kind!=='ligues'){
    await dialog.getByLabel(/Rechercher une/).fill(kind==='clubs'?'Entente':'Ligue')
    await dialog.locator('#territory-parent').selectOption(kind==='clubs'?'01001':'01')
    if(kind==='clubs')await dialog.getByText('Ligue : Ligue test 01',{exact:true}).waitFor()
   }
   await dialog.getByRole('button',{name:'Vérifier la saisie',exact:true}).click()
   await dialog.getByText('Le nom est obligatoire.',{exact:true}).waitFor()
   if(kind==='clubs')await dialog.getByText('Saisissez une date calendaire valide.',{exact:true}).waitFor()
   await dialog.getByRole('button',{name:'Annuler',exact:true}).click()
   if(kind==='ligues'){
    await page.getByRole('button',{name:'Page suivante',exact:true}).click()
    await page.getByText('Page 2 sur 4',{exact:true}).waitFor()
   }
   const name=kind==='ligues'?'Ligue test 11':kind==='ententes'?'Entente test':'Club test'
   await page.getByRole('button',{name:'Voir '+name,exact:true}).filter({visible:true}).click()
   await page.getByRole('heading',{name:new RegExp('^Fiche ')}).waitFor()
   await page.getByText('Informations générales',{exact:true}).waitFor()
   await page.getByText('Responsables',{exact:true}).waitFor()
   await page.getByText(kind==='ligues'?'Responsable test':'Aucun responsable désigné',{exact:true}).waitFor()
   if(kind==='ligues')await page.getByRole('heading',{name:'Fiche Ligue : Ligue test 11',exact:true}).waitFor()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   await page.screenshot({path:`docs/performance/territory/detail-${kind}-${viewport.width}.png`,fullPage:true,animations:'disabled'})
   if(kind==='ententes')assert.match(await page.getByRole('link',{name:'Voir Club test'}).getAttribute('href'),/clubs\/00001/)
   await page.getByRole('button',{name:'Consulter le formulaire de modification',exact:true}).click()
   const edit=page.getByRole('dialog')
   if(kind==='clubs')assert.equal(await edit.getByLabel('Date d’affiliation',{exact:true}).inputValue(),'08/12/2026')
   assert.equal(await edit.getByLabel(kind==='ligues'?'Identifiant de ligue':kind==='ententes'?'Identifiant d’entente':'Identifiant de club',{exact:true}).getAttribute('readonly'),'')
   if(kind!=='ligues')assert.equal(await edit.locator('#territory-parent').isDisabled(),true)
   await page.screenshot({path:`docs/performance/territory/form-${kind}-${viewport.width}.png`,fullPage:false,animations:'disabled'})
   await page.keyboard.press('Escape')
   await page.getByRole('button',{name:'Retour à la liste',exact:true}).click()
   if(kind==='ligues'){
    await page.getByText('Page 2 sur 4',{exact:true}).waitFor()
    await page.getByRole('combobox',{name:'Nombre d’éléments affichés',exact:true}).click()
    await page.getByRole('option',{name:'25',exact:true}).click()
    await page.getByText('Page 1 sur 2',{exact:true}).waitFor()
   }
   await page.getByRole('combobox',{name:'Statut',exact:true}).click()
   await page.getByRole('option',{name:'ACTIF',exact:true}).click()
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   fs.mkdirSync('docs/performance/territory',{recursive:true})
   await page.screenshot({path:`docs/performance/territory/${kind}-${viewport.width}.png`,fullPage:true})
   console.log(JSON.stringify({kind,width:viewport.width,interactions:'OK'}))
  }
  assert.deepEqual(errors,[]);assert.equal(apiCalls,0)
  results.push({viewport,threeLists:true,search:true,filters:true,pagination:true,pageSize:true,detail:true,returnPreservesPage:true,formsReadonly:true,parentSelection:true,keyboardEscape:true,overflow:false,apiCalls,errors})
  await page.close()
 }
 fs.writeFileSync('docs/performance/territory/interactions.json',JSON.stringify(results,null,2)+'\n')
 console.log(JSON.stringify(results))
}finally{await browser.close()}
