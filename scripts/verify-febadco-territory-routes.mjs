/* eslint-env node */
/* global document, innerWidth */
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const base=process.env.TERRITORY_TEST_BASE_URL||'http://localhost:3016'
// Ligues/API checks expect missing configuration; Ententes/Clubs are coming soon.
const checks=[]
for(const kind of ['ligues','ententes','clubs']){
 for(const path of [`/${kind}`,`/${kind}/TEST-ABSENT`]){
  const response=await fetch(base+path),body=await response.text()
  assert.equal(response.status,200)
  if(kind==='ligues'){
   assert.ok(body.includes('Lecture du territoire indisponible.'))
   assert.ok(body.includes('FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID'))
  }else assert.ok(body.includes('Bientôt disponible'))
  checks.push({path,status:response.status,unavailable:kind==='ligues',comingSoon:kind!=='ligues'})
 }
 const list=await fetch(base+'/api/'+kind)
 assert.equal(list.status,503)
 checks.push({path:'/api/'+kind,method:'GET',status:list.status})
 const detail=await fetch(base+`/api/${kind}/TEST-ABSENT`)
 assert.equal(detail.status,503)
 checks.push({path:`/api/${kind}/TEST-ABSENT`,method:'GET',status:detail.status})
 for(const [path,method] of [[`/api/${kind}`,'POST'],[`/api/${kind}/TEST-ABSENT`,'PATCH']]){
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:'{}'})
  assert.equal(response.status,409)
  checks.push({path,method,status:response.status})
 }
}
const browser=await chromium.launch()
fs.mkdirSync('docs/performance/territory',{recursive:true})
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport}),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+'/ligues')
  await page.getByRole('alert').getByText(/Lecture du territoire indisponible/).waitFor()
  if(viewport.width<1024)await page.getByRole('button',{name:'Ouvrir la navigation principale',exact:true}).click()
  assert.equal(await page.getByRole('link',{name:/^Ententes/}).filter({visible:true}).getAttribute('aria-disabled'),'true')
  await page.goto(base+'/ententes')
  await page.waitForURL('**/ententes')
  if(viewport.width<1024)await page.getByRole('button',{name:'Ouvrir la navigation principale',exact:true}).click()
  assert.equal(await page.getByRole('link',{name:/^Clubs/}).filter({visible:true}).getAttribute('aria-disabled'),'true')
  await page.goto(base+'/clubs')
  await page.waitForURL('**/clubs')
  await page.getByRole('heading',{name:'Bientôt disponible',exact:true}).waitFor()
  assert.deepEqual(errors,[])
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  await page.screenshot({path:`docs/performance/territory/unavailable-${viewport.width}.png`,fullPage:true,animations:'disabled'})
  checks.push({viewport,navigation:true,unavailable:true,errors:0})
  await page.close()
 }
}finally{await browser.close()}
fs.writeFileSync('docs/performance/territory/routes.json',JSON.stringify(checks,null,2)+'\n')
console.log(JSON.stringify(checks))
