/* eslint-env node */
import fs from 'node:fs'
import nextEnv from '@next/env'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}})
const {buildSync}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
fs.mkdirSync('tmp',{recursive:true})
buildSync({stdin:{contents:"export {authStore} from './lib/febadco/auth/store';export {prepareFirstAdmin,commitFirstAdmin} from './lib/febadco/auth/bootstrap'",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/febadco-bootstrap-runtime.cjs'})
const {authStore,prepareFirstAdmin,commitFirstAdmin}=require('../tmp/febadco-bootstrap-runtime.cjs')
const value=flag=>process.argv[process.argv.indexOf(flag)+1]
try{
 if(!process.argv.includes('--execute'))throw new Error('EXECUTE_REQUIRED')
 const prepared=await prepareFirstAdmin(authStore,value('--name'),value('--email'))
 // Write credentials before remote persistence so a partial network failure cannot lose access.
 const file='tmp/FEBADCO-premier-acces.txt'
 fs.writeFileSync(file,`Connexion : http://localhost:3006/login\nNom : ${prepared.row.nom_complet}\nE-mail : ${prepared.row.email}\nMot de passe temporaire : ${prepared.password}\nExpiration : ${prepared.expires}\nChangement obligatoire a la premiere connexion.\nConserver ce fichier prive puis le supprimer apres activation.\n`,{flag:'wx',mode:0o600})
 await commitFirstAdmin(authStore,prepared)
 console.log(JSON.stringify({created:true,persistenceConfirmed:true,temporaryAccessFile:file,expiresInHours:24,secretPrinted:false}))
}catch(error){console.log(JSON.stringify({created:false,category:/^BOOTSTRAP_|EXECUTE_REQUIRED/.test(error.message)?error.message:typeof error.code==='number'?error.code:'source-or-configuration'}));process.exitCode=1}
