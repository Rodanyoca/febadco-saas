/* eslint-env node */
import fs from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const browser=await chromium.launch()
const statuses=[],errors=[]
const base=process.env.FEBADCO_DEV_CHECK_URL||'http://localhost:3016'
try{
 const page=await browser.newPage()
 page.on('pageerror',error=>errors.push(error.message))
 for(const route of ['ligues','ligues']){
  const response=await page.goto(`${base}/${route}`,{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>null)
  statuses.push(response?.status() ?? 0)
  if(fs.readFileSync('tmp/territory-dev.err.log','utf8').includes('FATAL'))break
 }
 // Trigger the real development watcher without changing source bytes.
 const source='app/ligues/page.tsx',original=fs.readFileSync(source)
 for(let i=0;i<2;i++){
  const now=new Date();fs.utimesSync(source,now,now)
  await page.waitForTimeout(1200)
  const response=await page.reload({waitUntil:'domcontentloaded',timeout:60000}).catch(()=>null)
  statuses.push(response?.status() ?? 0)
 }
 assert.deepEqual(fs.readFileSync(source),original)
 await page.waitForTimeout(1200)
 const log=['tmp/territory-dev.out.log','tmp/territory-dev.err.log'].filter(file=>fs.existsSync(file)).map(file=>fs.readFileSync(file,'utf8')).join('\n')
 const panicDetected=/FATAL|TurbopackInternalError|Next\.js package not found/.test(log)
 console.log(JSON.stringify({statuses,panicDetected,clientErrors:errors.length}))
 assert.ok(!panicDetected,'Panique Turbopack détectée dans le journal du serveur')
 assert.ok(statuses.every(status=>status===200),'Route de développement en erreur')
 assert.equal(errors.length,0,'Erreur JavaScript dans le navigateur')
}finally{await browser.close()}
