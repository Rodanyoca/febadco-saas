/* eslint-env node */
/* global document, innerWidth */
import fs from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const base=process.env.FEBADCO_AUTH_CHECK_URL||'http://localhost:3006'
const credentials=fs.readFileSync('tmp/FEBADCO-premier-acces.txt','utf8')
const email=credentials.match(/^E-mail : (.+)$/m)?.[1],password=credentials.match(/^Mot de passe temporaire : (.+)$/m)?.[1]
assert.ok(email&&password,'Fichier privé de premier accès absent ou incomplet')
const browser=await chromium.launch(),errors=[]
fs.mkdirSync('docs/performance/auth',{recursive:true})
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage()
 page.on('pageerror',error=>errors.push(error.name))
 await page.goto(base+'/athletes',{waitUntil:'networkidle'})
 assert.equal(new URL(page.url()).pathname,'/login')
 await page.getByRole('heading',{name:'Espace institutionnel',exact:true}).waitFor()
 await page.screenshot({path:'docs/performance/auth/login-1440.png',fullPage:true,animations:'disabled'})
 const csrf=await page.request.post(base+'/api/auth/login',{headers:{Origin:'https://foreign.invalid'},data:{email:'synthetic@example.invalid',password:'synthetic'}})
 assert.equal(csrf.status(),403)
 const anonymous=await page.request.get(base+'/api/febadco/actors/athletes/synthetic')
 assert.equal(anonymous.status(),401)
 await page.getByLabel('Adresse e-mail',{exact:true}).fill(email)
 await page.getByLabel('Mot de passe',{exact:true}).fill(password)
 await page.getByRole('button',{name:'Afficher le mot de passe',exact:true}).click()
 assert.equal(await page.getByLabel('Mot de passe',{exact:true}).getAttribute('type'),'text')
 await page.getByRole('button',{name:'Masquer le mot de passe',exact:true}).click()
 await page.getByRole('button',{name:'Se connecter',exact:true}).click()
 await page.waitForURL('**/activation',{timeout:90000})
 await page.getByRole('heading',{name:'Activer mon compte',exact:true}).waitFor()
 const me=await page.request.get(base+'/api/auth/me'),data=await me.json()
 assert.equal(me.status(),200);assert.equal(data.user.superAdmin,true);assert.equal(data.user.mustChangePassword,true)
 assert.ok(!Object.keys(data.user).some(key=>/hash|passwordHash|secret|version/i.test(key)))
 const cookie=(await context.cookies()).find(item=>item.name==='febadco_session')
 assert.ok(cookie?.httpOnly);assert.equal(cookie.sameSite,'Lax')
 const restricted=await page.request.get(base+'/api/febadco/actors/athletes/synthetic')
 assert.equal(restricted.status(),403)
 // Keep the real account temporary: the owner chooses their personal password.
 await page.goto(base+'/athletes',{waitUntil:'networkidle'})
 assert.equal(new URL(page.url()).pathname,'/activation')
 await page.getByRole('button',{name:'Déconnexion',exact:true}).click()
 await page.waitForURL('**/login',{timeout:30000})
 assert.equal((await page.request.get(base+'/api/auth/me')).status(),401)
 await context.addCookies([{name:'febadco_session',value:'tampered.synthetic',url:base}])
 assert.equal((await page.request.get(base+'/api/auth/me')).status(),401)
 await context.clearCookies()
 const mobilePage=await context.newPage()
 await mobilePage.setViewportSize({width:390,height:844})
 await mobilePage.goto(base+'/login',{waitUntil:'networkidle'})
 await mobilePage.getByLabel('Adresse e-mail',{exact:true}).waitFor()
 assert.equal(await mobilePage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 await mobilePage.screenshot({path:'docs/performance/auth/login-390.png',fullPage:true,animations:'disabled'})
 const results={realServer:true,anonymousRedirect:true,anonymousApi401:true,crossOrigin403:true,realLoginPersisted:true,temporaryActivationRequired:true,protectedData403BeforeActivation:true,httpOnlyCookie:true,sameSiteLax:true,publicSessionWithoutSecrets:true,logout:true,tamperedSession401:true,mobileOverflow:false,realPasswordChanged:false,errors}
 assert.deepEqual(errors,[])
 fs.writeFileSync('docs/performance/auth/live-checks.json',JSON.stringify(results,null,2)+'\n')
 console.log(JSON.stringify(results))
}finally{await browser.close()}
