/* eslint-env node */
/* global document, innerWidth, window */
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const {buildSync}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const source=`import React from 'react';import{AppRouterContext}from'next/dist/shared/lib/app-router-context.shared-runtime';import{createRoot}from'react-dom/client';import{FebadcoActorsClient}from'./components/actors/febadco-actors-client';const kind=location.pathname.split('/').pop();const actors=Array.from({length:32},(_,i)=>({id:'TEST-'+String(i+1).padStart(4,'0'),bwf:'BWF-'+(i+1),name:'Synthétique '+String(i+1).padStart(2,'0'),sex:i%2?'FEMININ':'MASCULIN',birth:'2000-01-01',nationality:'TEST',affiliation:i===0?'':'2026-01-01',leagueId:'01',leagueName:'Ligue test',leagueResolved:true,status:i%2?'INACTIF':'ACTIF',qualification:['coachs','arbitres','medecins','autres-acteurs'].includes(kind)?'Qualification test':''}));createRoot(document.getElementById('root')).render(<AppRouterContext.Provider value={{refresh(){}}}><FebadcoActorsClient kind={kind} actors={actors}/></AppRouterContext.Provider>);`
console.log('Préparation du montage acteurs')
const js=buildSync({stdin:{contents:source,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},tsconfig:'tsconfig.json'}).outputFiles[0].text
console.log('Montage acteurs compilé')
const cssDir='.next/static',css=fs.readdirSync(cssDir,{recursive:true}).filter(file=>file.endsWith('.css')).map(file=>fs.readFileSync(path.join(cssDir,file),'utf8')).join('\n')
console.log('Ouverture du navigateur de vérification')
const browser=await chromium.launch()
console.log('Navigateur de vérification prêt')
const results=[]
fs.mkdirSync('docs/performance/actors',{recursive:true})
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  if(process.argv.includes('--mobile-only')&&viewport.width!==390)continue
  const page=await browser.newPage({viewport}),errors=[];let calls=0,mutations=0;const failures=new Set()
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url())
   if(url.pathname.startsWith('/api/febadco/actors/')){
    calls++
    if(route.request().method()!=='GET'){mutations++;return route.fulfill({status:409,json:{error:'Écritures verrouillées'}})}
    const id=url.pathname.split('/').at(-1),key=url.pathname
    if(id==='TEST-0032'&&!failures.has(key)){failures.add(key);return route.fulfill({status:503,json:{error:'Coordonnées temporairement indisponibles.'}})}
    if(id==='TEST-0001')await new Promise(resolve=>setTimeout(resolve,700))
    return route.fulfill({json:{contact:{telephone:'TEST',email:id+'@example.invalid',observations:'Observation de test'}}}).catch(()=>{})
   }
   if(decodeURIComponent(url.pathname)==='/Image 1.png')return route.fulfill({contentType:'image/png',body:fs.readFileSync('public/Image 1.png')})
   if(url.pathname==='/synthetic-actors.js')return route.fulfill({contentType:'application/javascript',body:js})
   if(url.hostname==='actors.test')return route.fulfill({contentType:'text/html',body:`<html lang="fr" class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/synthetic-actors.js"></script></body></html>`})
   return route.abort()
  })
  for(const kind of ['athletes','coachs','arbitres','officiels','medecins','autres-acteurs']){
   const baseline=calls
   await page.goto('http://actors.test/'+kind)
   await page.getByText('1–10 sur 32',{exact:true}).waitFor()
   await page.getByText('Recherche',{exact:true}).waitFor()
   if(kind==='athletes'){
    assert.equal(await page.getByText('Registre fédéral',{exact:true}).count(),0)
    assert.equal(await page.getByRole('button',{name:'Actualiser',exact:true}).count(),0)
    await page.getByRole('button',{name:'Créer un athlète',exact:true}).waitFor()
    await page.getByText('Liste des athlètes FEBADCO',{exact:true}).waitFor()
   }
   assert.equal(await page.locator('label[for="actor-sort"]').textContent(),'Trier par')
   assert.equal(await page.getByRole('combobox',{name:'Trier par',exact:true}).textContent(),'Nom complet')
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('img[alt="Logo FEBADCO"]')).some(img=>img.clientWidth>0&&img.complete&&img.naturalWidth>0))
   await page.getByText(/01\/01\/2026/).filter({visible:true}).first().waitFor()
   if(process.argv.includes('--screenshots-only')){
    await page.screenshot({path:`docs/performance/actors/list-${kind}-${viewport.width}.png`,fullPage:true,animations:'disabled'})
    await page.getByRole('button',{name:'Voir Synthétique 03',exact:true}).filter({visible:true}).click()
    await page.getByText('TEST-0003@example.invalid',{exact:true}).waitFor()
    await page.waitForFunction(()=>window.scrollY===0)
    await page.getByText('01/01/2000',{exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    await page.screenshot({path:`docs/performance/actors/detail-${kind}-${viewport.width}.png`,fullPage:true,animations:'disabled'})
    assert.equal(await page.getByRole('link').count(),0)
    const affiliation=page.getByRole('region',{name:'Rattachement fédéral',exact:true})
    await affiliation.getByRole('heading',{name:'Synthétique 03',exact:true}).waitFor()
    await affiliation.getByText('Ligue test',{exact:true}).waitFor()
    await affiliation.getByText('01/01/2026',{exact:true}).waitFor()
    await affiliation.getByText('BWF-3',{exact:true}).waitFor()
    for(const value of ['Synthétique 03','Ligue test','01/01/2026'])assert.equal(await page.getByText(value,{exact:true}).filter({visible:true}).count(),1)
    const labels=await page.locator('dl:visible dt').allTextContents()
    assert.equal(new Set(labels).size,labels.length,'Chaque champ de fiche apparaît une seule fois')
    await page.getByRole('button',{name:'Consulter le formulaire de modification',exact:true}).click()
    const formLabels=await page.getByRole('dialog').locator('label').allTextContents()
    assert.equal(new Set(formLabels).size,formLabels.length,'Chaque champ du formulaire apparaît une seule fois')
    assert.deepEqual(formLabels.slice(0,5),['Nom complet','Sexe','Date de naissance','Lieu de naissance','Nationalité'])
    assert.equal(await page.getByRole('dialog').getByRole('button',{name:'Enregistrer',exact:true}).isDisabled(),true)
    await page.screenshot({path:`docs/performance/actors/form-${kind}-${viewport.width}.png`,fullPage:false,animations:'disabled'})
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.activeElement?.textContent==='Consulter le formulaire de modification')
    results.push({kind,width:viewport.width,finalCompactLayout:true,datesWithSlashes:true,overflow:false})
    console.log(JSON.stringify(results.at(-1)))
    continue
   }
   await page.getByRole('button',{name:'Page suivante',exact:true}).click()
   await page.getByText('11–20 sur 32',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Voir Synthétique 11',exact:true}).filter({visible:true}).click()
   await page.getByRole('heading',{name:/^Fiche /}).waitFor()
   await page.getByText('TEST-0011@example.invalid',{exact:true}).waitFor()
   assert.equal(calls-baseline,1)
   assert.equal(await page.getByRole('dialog').count(),0)
   await page.getByRole('button',{name:'Consulter le formulaire de modification',exact:true}).click()
   const edit=page.getByRole('dialog')
   assert.equal(await edit.getByRole('button',{name:'Enregistrer',exact:true}).isDisabled(),true)
   assert.equal(await edit.getByLabel('Date d’affiliation',{exact:true}).inputValue(),'01/01/2026')
   assert.equal(await edit.getByLabel('Nom complet',{exact:true}).getAttribute('readonly'),'')
   await page.screenshot({path:`docs/performance/actors/form-${kind}-${viewport.width}.png`,fullPage:false,animations:'disabled'})
   await edit.getByRole('button',{name:'Annuler',exact:true}).click()
   await page.waitForFunction(()=>document.activeElement?.textContent==='Consulter le formulaire de modification')
   assert.equal(calls-baseline,1)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   await page.screenshot({path:`docs/performance/actors/detail-${kind}-${viewport.width}.png`,fullPage:true,animations:'disabled'})
   await page.getByRole('button',{name:'Retour à la liste',exact:true}).click()
   await page.getByText('11–20 sur 32',{exact:true}).waitFor()
   await page.getByRole('button',{name:kind==='athletes'?'Créer un athlète':/^Ajouter un /}).click()
   assert.equal(await page.getByRole('dialog').getByRole('button',{name:'Enregistrer',exact:true}).isDisabled(),true)
   await page.keyboard.press('Escape')
   await page.getByRole('combobox',{name:'Lignes par page',exact:true}).click();await page.getByRole('option',{name:'25',exact:true}).click()
   await page.getByText('1–25 sur 32',{exact:true}).waitFor()
   await page.getByRole('searchbox',{name:'Rechercher',exact:true}).fill('ABSENT')
   await page.getByText('0–0 sur 0',{exact:true}).waitFor()
   await page.getByRole('searchbox',{name:'Rechercher',exact:true}).fill('BWF-32')
   await page.getByText('1–1 sur 1',{exact:true}).waitFor()
   assert.equal(calls-baseline,1)
   await page.getByRole('button',{name:'Voir Synthétique 32',exact:true}).filter({visible:true}).click()
   await page.getByRole('button',{name:'Réessayer',exact:true}).click()
   await page.getByText('TEST-0032@example.invalid',{exact:true}).waitFor()
   assert.equal(calls-baseline,3)
   await page.getByRole('button',{name:'Retour à la liste',exact:true}).click()
   await page.getByRole('button',{name:'Voir Synthétique 32',exact:true}).filter({visible:true}).waitFor()
   await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Voir Synthétique 32')
   await page.getByRole('searchbox',{name:'Rechercher',exact:true}).fill('')
   await page.getByText('1–25 sur 32',{exact:true}).waitFor()
   await page.getByRole('combobox',{name:'Statut',exact:true}).click();await page.getByRole('option',{name:'ACTIF',exact:true}).click()
   await page.getByText('1–16 sur 16',{exact:true}).waitFor()
   const pendingContact=page.waitForRequest(request=>request.url().includes(`/api/febadco/actors/${kind}/TEST-0001`))
   await page.getByRole('button',{name:'Voir Synthétique 01',exact:true}).filter({visible:true}).click()
   await pendingContact
   await page.getByText('Chargement des coordonnées...',{exact:true}).waitFor()
   await page.getByRole('region',{name:'Rattachement fédéral',exact:true}).getByText('Non renseignée',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Retour à la liste',exact:true}).click()
   await page.getByRole('button',{name:'Voir Synthétique 03',exact:true}).filter({visible:true}).click()
   await page.getByText('TEST-0003@example.invalid',{exact:true}).waitFor()
   await page.waitForTimeout(800)
   assert.equal(await page.getByText('TEST-0001@example.invalid',{exact:true}).count(),0)
   await page.getByRole('button',{name:'Retour à la liste',exact:true}).click()
   await page.getByRole('combobox',{name:'Trier par',exact:true}).click();await page.getByRole('option',{name:'Nom Z → A',exact:true}).click()
   await page.getByRole('button',{name:'Voir Synthétique 31',exact:true}).filter({visible:true}).waitFor()
   if(['coachs','arbitres','medecins','autres-acteurs'].includes(kind)){
    await page.getByRole('combobox',{name:kind==='coachs'?'Niveau':kind==='arbitres'?'Grade':kind==='medecins'?'Spécialité':'Type',exact:true}).click()
    await page.getByRole('option',{name:'Qualification test',exact:true}).click()
   }
   assert.equal(calls-baseline,5)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   await page.screenshot({path:`docs/performance/actors/list-${kind}-${viewport.width}.png`,fullPage:true,animations:'disabled'})
   await page.getByRole('button',{name:'Consulter le formulaire de modification de Synthétique 03',exact:true}).filter({visible:true}).click()
   await page.waitForFunction(()=>document.getElementById('actor-preview-1-1')?.value==='TEST-0003@example.invalid')
   assert.equal(await page.getByRole('dialog').getByRole('button',{name:'Enregistrer',exact:true}).isDisabled(),true)
   await page.keyboard.press('Escape')
   assert.equal(calls-baseline,6)
   results.push({kind,width:viewport.width,search:true,filters:true,sort:true,pagination:true,returnPreservesPage:true,fullPageDetail:true,readonlyPreviews:true,retry:true,staleContactRejected:true,contactCalls:calls-baseline})
   console.log(JSON.stringify(results.at(-1)))
  }
  assert.equal(mutations,0);assert.deepEqual(errors,[])
  await page.close()
 }
 fs.writeFileSync(`docs/performance/actors/${process.argv.includes('--screenshots-only')?'visuals':'interactions'}.json`,JSON.stringify(results,null,2)+'\n')
}finally{await browser.close()}
