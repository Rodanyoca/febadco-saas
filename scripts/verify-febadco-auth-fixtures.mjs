/* eslint-env node */
/* global document, getComputedStyle, innerWidth */
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {schemas} from '../lib/febadco/auth/schema.ts'
import {login,authenticate,changePassword,AuthFailure} from '../lib/febadco/auth/service.ts'
import {createSessionToken} from '../lib/febadco/auth/session-token.ts'
import {hashPassword} from '../lib/febadco/auth/password.ts'
import {publicUser} from '../lib/febadco/auth/authorization.ts'
import {LOGIN_MESSAGES} from '../lib/febadco/auth/login-contract.ts'
const {buildSync}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../fevoco-managment/node_modules/playwright/index.mjs')
const source=`import React from 'react';import{createRoot}from'react-dom/client';import{LoginForm}from'./components/auth/login-form';import{PasswordForm}from'./components/auth/password-form';import{Header}from'./components/dashboard/header';import{SessionProvider}from'./components/auth/session-context';const path=location.pathname;createRoot(document.getElementById('root')).render(<SessionProvider user={window.syntheticSession}>{path==='/login'?<LoginForm/>:<><Header title={path==='/activation'?'Activer mon compte':path==='/mon-compte'?'Mon compte':'Tableau de bord test'}/>{path!=='/'&&<main className="p-4"><PasswordForm activation={path==='/activation'}/></main>}</>}</SessionProvider>);`
const js=buildSync({stdin:{contents:source,loader:'tsx',resolveDir:process.cwd()},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},tsconfig:'tsconfig.json'}).outputFiles[0].text
const builtCss=fs.existsSync('.next/static')?fs.readdirSync('.next/static',{recursive:true}).filter(file=>String(file).endsWith('.css')).map(file=>fs.readFileSync('.next/static/'+file,'utf8')).join('\n'):''
const loginCss=fs.readFileSync('app/login/login.css','utf8')
const css=builtCss+'\n'+loginCss
const secret='synthetic-auth-key-not-for-production-0123456789',initialPassword='Fixture-Temporaire-2026!',initialHash=await hashPassword(initialPassword),results=[]
const browser=await chromium.launch()
fs.mkdirSync('docs/performance/auth',{recursive:true})
try{
 for(const viewport of [{width:1440,height:900,shot:'login-harmonized-1440.png',desktop:true},{width:1024,height:600,shot:'login-harmonized-1024.png',desktop:true},{width:390,height:844,shot:'login-harmonized-390.png',desktop:false},{width:320,height:568,shot:'login-harmonized-320.png',desktop:false},{width:844,height:390,shot:null,desktop:false}]){
  const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height}}),errors=[],now=new Date().toISOString()
  const rows={USERS:[{id_user:'00001',nom_complet:'Compte synthétique',email:'fixture@example.invalid',password_hash:initialHash,type_user:'ADMIN',est_super_admin:'TRUE',doit_changer_mot_de_passe:'TRUE',statut:'ACTIF',date_creation:now,date_modification_mot_de_passe:'',derniere_connexion:'',session_version:'1',date_expiration_acces_temporaire:new Date(Date.now()+3600000).toISOString()}],USER_AUTORISATIONS:[],AUTH_TENTATIVES:[],JOURNAL_OPERATIONS:[]}
  const store={async read(names){return Object.fromEntries(names.map(name=>[name,{headers:[...schemas[name]],rows:structuredClone(rows[name])}]))},async append(name,row){rows[name].push({...row})},async updateUser(id,values,expected={}){const row=rows.USERS.find(row=>row.id_user===id);assert.ok(row);assert.ok(Object.entries(expected).every(([key,value])=>row[key]===value));Object.assign(row,values)}}
  let mode='unavailable',loginRequests=0,passwordRequests=0,firstToken=''
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),cookie=request.headers().cookie?.match(/febadco_session=([^;]+)/)?.[1]
   if(url.pathname==='/synthetic-auth.js')return route.fulfill({contentType:'application/javascript',body:js})
   if(decodeURIComponent(url.pathname)==='/Image 1.png')return route.fulfill({contentType:'image/png',body:fs.readFileSync('public/Image 1.png')})
   if(url.pathname.startsWith('/api/auth/')){
    try{
     if(url.pathname.endsWith('/logout'))return route.fulfill({json:{ok:true},headers:{'Set-Cookie':'febadco_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax'}})
     const body=request.postDataJSON();let user
     if(url.pathname.endsWith('/login')){
      loginRequests++
      if(mode==='unavailable'){mode='rate';throw new AuthFailure('UNAVAILABLE',503)}
      if(mode==='rate'){mode='network';throw new AuthFailure('LIMIT',429,300)}
      if(mode==='network'){mode='fake';return route.abort('failed')}
      if(mode==='fake'){mode='live';return route.fulfill({status:200,json:{ok:true,redirectTo:'https://evil.invalid'}})}
      const principal=await login({store,email:body.email,password:body.password,ip:'synthetic',secret});user=principal.user
     }else{
      passwordRequests++
      const principal=await authenticate(store,cookie,secret)
      assert.equal(body.newPassword,body.confirmPassword)
      user=await changePassword({store,principal,current:body.currentPassword,password:body.newPassword})
     }
     const token=await createSessionToken({idUser:user.id,sessionVersion:user.version,secret});if(!firstToken)firstToken=token
     return route.fulfill({json:{ok:true,redirectTo:user.mustChangePassword?'/activation':'/'},headers:{'Set-Cookie':`febadco_session=${token}; Path=/; HttpOnly; SameSite=Lax`}})
    }catch(error){
     const failure=error instanceof AuthFailure?error:new AuthFailure('UNAVAILABLE',503)
     return route.fulfill({status:failure.status,headers:failure.retryAfterSeconds?{'Retry-After':String(failure.retryAfterSeconds)}:{},json:{ok:false,code:failure.code,error:'synthetic-server-detail-must-not-leak'}})
    }
   }
   if(url.hostname==='auth.test'){
    let user=null
    if(url.pathname!=='/login'){
     try{const principal=await authenticate(store,cookie,secret);user=publicUser(principal);if(user.mustChangePassword&&url.pathname!=='/activation')return route.fulfill({status:302,headers:{Location:'/activation'},body:''})}catch{return route.fulfill({status:302,headers:{Location:'/login'},body:''})}
    }
    return route.fulfill({contentType:'text/html',body:`<html lang="fr" class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>window.syntheticSession=${JSON.stringify(user)}</script><script src="/synthetic-auth.js"></script></body></html>`})
   }
   return route.abort()
  })
  await page.goto('http://auth.test/login')
  await page.getByRole('heading',{name:'Espace institutionnel',exact:true}).waitFor()
  assert.equal(loginRequests,0)
  // Vérifier la composition harmonisée (fond clair #f4f7fb desktop, logo mobile 240px, liens légaux et DS Concept)
  const layout=await page.evaluate(()=>{
   const hero=document.querySelector('.febadco-login-hero'),mobile=document.querySelector('.febadco-login-mobile-brand')
   return {
    overflow:document.documentElement.scrollWidth>innerWidth,
    heroDisplay:hero?getComputedStyle(hero).display:'',
    heroBg:hero?getComputedStyle(hero).backgroundColor:'',
    mobileDisplay:mobile?getComputedStyle(mobile).display:'',
    mobileWidth:mobile?Math.round(mobile.getBoundingClientRect().width):0,
   }
  })
  assert.equal(layout.overflow,false)
  if(viewport.desktop){
   assert.equal(layout.heroBg,'rgb(244, 247, 251)')
   assert.equal(layout.mobileDisplay,'none')
  }else{
   assert.equal(layout.heroDisplay,'none')
   assert.equal(layout.mobileDisplay,'flex')
   assert.ok(layout.mobileWidth>=200&&layout.mobileWidth<=244)
  }
  await page.getByRole('link',{name:'Politique de confidentialité',exact:true}).waitFor()
  await page.getByRole('link',{name:'Conditions d’utilisation',exact:true}).waitFor()
  await page.getByText('DS Concept',{exact:true}).waitFor()
  if(viewport.shot)await page.screenshot({path:`docs/performance/auth/${viewport.shot}`,fullPage:true,animations:'disabled'})

  // Validation française sans appel réseau + focus premier champ invalide
  await page.getByRole('button',{name:'Se connecter',exact:true}).click()
  assert.equal(loginRequests,0)
  await page.getByText(LOGIN_MESSAGES.emailRequired,{exact:true}).waitFor()
  await page.getByText(LOGIN_MESSAGES.passwordRequired,{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'login-email')

  // E-mail invalide sans appel réseau
  await page.getByLabel('Adresse e-mail',{exact:true}).fill('pas-un-email')
  await page.getByLabel('Mot de passe',{exact:true}).fill('incorrect')
  await page.getByRole('button',{name:'Se connecter',exact:true}).click()
  assert.equal(loginRequests,0)
  await page.getByText(LOGIN_MESSAGES.emailInvalid,{exact:true}).waitFor()

  // Toggle visibilité mot de passe
  await page.getByRole('button',{name:'Afficher le mot de passe',exact:true}).click()
  assert.equal(await page.getByLabel('Mot de passe',{exact:true}).getAttribute('type'),'text')
  await page.getByRole('button',{name:'Masquer le mot de passe',exact:true}).click()
  assert.equal(await page.getByLabel('Mot de passe',{exact:true}).getAttribute('type'),'password')

  // Scénarios d'erreurs distincts sur les deux formats principaux (1440 et 390)
  if(viewport.width===1440||viewport.width===390){
   await page.getByLabel('Adresse e-mail',{exact:true}).fill('fixture@example.invalid')
   // 503 service indisponible (ne fuit jamais le détail serveur)
   await page.getByRole('button',{name:'Se connecter',exact:true}).click()
   await page.getByText(LOGIN_MESSAGES.service,{exact:true}).waitFor()
   assert.equal(await page.getByRole('button',{name:'Se connecter',exact:true}).isEnabled(),true)
   // 429 limitation + heure locale calculée depuis Retry-After
   await page.getByRole('button',{name:'Se connecter',exact:true}).click()
   await page.getByText(/Trop de tentatives\. Réessayez plus tard\. Nouvelle tentative possible à /).waitFor()
   // Erreur réseau distincte
   await page.getByRole('button',{name:'Se connecter',exact:true}).click()
   await page.getByText(LOGIN_MESSAGES.network,{exact:true}).waitFor()
   // Faux succès 200 avec destination externe refusé
   await page.getByRole('button',{name:'Se connecter',exact:true}).click()
   await page.getByText(LOGIN_MESSAGES.service,{exact:true}).waitFor()
   // 401 identifiants invalides
   await page.getByRole('button',{name:'Se connecter',exact:true}).click()
   await page.getByText(LOGIN_MESSAGES.credentials,{exact:true}).waitFor()
   // Double soumission empêchée + parcours complet activation / changement mot de passe / déconnexion
   await page.getByLabel('Mot de passe',{exact:true}).fill(initialPassword)
   const before=loginRequests
   await page.locator('form').evaluate(form=>{form.requestSubmit();form.requestSubmit()})
   await page.waitForURL('**/activation');assert.equal(loginRequests-before,1)
   await page.getByLabel('Mot de passe temporaire',{exact:true}).fill(initialPassword)
   await page.getByLabel('Nouveau mot de passe',{exact:true}).fill('Fixture-Nouveau-2026!')
   await page.getByLabel('Confirmer le nouveau mot de passe',{exact:true}).fill('Fixture-Different-2026!')
   await page.getByRole('button',{name:'Activer mon compte',exact:true}).click()
   await page.getByText('Les deux nouveaux mots de passe ne correspondent pas.',{exact:true}).waitFor();assert.equal(passwordRequests,0)
   await page.getByLabel('Confirmer le nouveau mot de passe',{exact:true}).fill('Fixture-Nouveau-2026!')
   await page.getByRole('button',{name:'Activer mon compte',exact:true}).click();await page.waitForURL('http://auth.test/')
   assert.equal(rows.USERS[0].session_version,'2');assert.equal(rows.USERS[0].doit_changer_mot_de_passe,'FALSE')
   await assert.rejects(authenticate(store,firstToken,secret))
   await page.goto('http://auth.test/mon-compte')
   await page.getByLabel('Mot de passe actuel',{exact:true}).fill('Fixture-Nouveau-2026!')
   await page.getByLabel('Nouveau mot de passe',{exact:true}).fill('Fixture-Final-2026!')
   await page.getByLabel('Confirmer le nouveau mot de passe',{exact:true}).fill('Fixture-Final-2026!')
   await page.getByRole('button',{name:'Enregistrer mon mot de passe',exact:true}).click();await page.waitForURL('http://auth.test/')
   assert.equal(rows.USERS[0].session_version,'3');assert.equal(passwordRequests,2)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   // Vérifier le bandeau supérieur harmonisé : aucun nom d'utilisateur, bouton Déconnexion avec texte
   assert.equal(await page.locator('header').getByText('Compte synthétique').count(),0)
   await page.getByRole('button',{name:'Déconnexion',exact:true}).click();await page.waitForURL('**/login')
  }
  assert.deepEqual(errors,[])
  results.push({width:viewport.width,height:viewport.height,desktop:viewport.desktop,harmonizedHero:viewport.desktop?layout.heroBg==='rgb(244, 247, 251)':true,overflow:false,validation:true,errors:0})
  await page.close()
 }
 fs.writeFileSync('docs/performance/auth/fixture-checks.json',JSON.stringify(results,null,2)+'\n')
 console.log(JSON.stringify(results))
}finally{await browser.close()}
