/* eslint-env node */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require=createRequire(import.meta.url)

test('Drive seul conserve les constructeurs v3 et OAuth2, sans appel réseau',()=>{
 const {google}=require('googleapis'),leaf=require('googleapis/build/src/apis/drive/index.js')
 assert.equal(leaf.auth.OAuth2,google.auth.OAuth2)
 const auth=new leaf.auth.OAuth2('synthetic-client','synthetic-secret')
 auth.setCredentials({refresh_token:'synthetic-refresh'})
 const previous=google.drive({version:'v3',auth}),current=leaf.drive({version:'v3',auth})
 assert.equal(current.constructor,previous.constructor)
 assert.equal(current.context._options.auth,auth)
 for(const method of ['get','create','update','delete'])assert.equal(current.files[method],previous.files[method])
 assert.equal(auth.credentials.refresh_token,'synthetic-refresh')
})

test('les trois services de fichiers évitent le catalogue complet Google',()=>{
 for(const file of ['lib/google-document-file.ts','lib/google-actor-avatar.ts','lib/google-club-logo.ts']){
  const source=readFileSync(file,'utf8')
  assert.ok(!/from\s+["']googleapis["']/.test(source))
  assert.ok(source.includes('googleapis/build/src/apis/drive/index.js'))
 }
})
