/* eslint-env node */
import fs from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import nextEnv from '@next/env'
const require=createRequire(import.meta.url)
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}})
const {buildSync}=await import(process.env.ESBUILD_MODULE||'../../fecot-managment/node_modules/esbuild/lib/main.js')
fs.mkdirSync('tmp',{recursive:true})
buildSync({stdin:{contents:"export {authStore} from './lib/febadco/auth/store';export {directory} from './lib/febadco/auth/schema';export {hashPassword} from './lib/febadco/auth/password'",resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/febadco-reset-runtime.cjs'})
const {authStore,directory,hashPassword}=require('../tmp/febadco-reset-runtime.cjs')
try{
 if(!process.argv.includes('--execute'))throw new Error('RESET_EXECUTE_REQUIRED')
 const index=process.argv.indexOf('--email'),email=index<0?'':String(process.argv[index+1]||'').trim().toLowerCase()
 if(!/^\S+@\S+\.\S+$/.test(email))throw new Error('RESET_EMAIL_INVALID')
 const users=(await directory(authStore)).users,matches=users.filter(user=>user.email===email)
 if(matches.length!==1||matches[0].status!=='ACTIF')throw new Error('RESET_ACCOUNT_UNAVAILABLE')
 const user=matches[0],password=randomBytes(24).toString('base64url'),now=new Date().toISOString(),expires=new Date(Date.now()+86400000).toISOString(),hash=await hashPassword(password)
 const file=fs.existsSync('tmp/FEBADCO-acces-reinitialise.txt')?`tmp/FEBADCO-acces-reinitialise-${Date.now()}.txt`:'tmp/FEBADCO-acces-reinitialise.txt'
 fs.writeFileSync(file,`Connexion : http://localhost:3006/login\nNom : ${user.name}\nE-mail : ${user.email}\nNouveau mot de passe temporaire : ${password}\nExpiration : ${expires}\nAnciennes sessions invalidees. Changement obligatoire a la connexion.\nConserver ce fichier prive puis le supprimer apres activation.\n`,{flag:'wx',mode:0o600})
 await authStore.updateUser(user.id,{password_hash:hash,doit_changer_mot_de_passe:'TRUE',date_expiration_acces_temporaire:expires,date_modification_mot_de_passe:now,session_version:String(user.version+1)},{password_hash:user.passwordHash,session_version:String(user.version),statut:'ACTIF'})
 const confirmed=(await directory(authStore)).users.find(row=>row.id===user.id)
 if(!confirmed||confirmed.passwordHash!==hash||confirmed.version!==user.version+1||!confirmed.mustChangePassword||confirmed.type!==user.type||confirmed.superAdmin!==user.superAdmin)throw new Error('RESET_WRITE_UNCONFIRMED')
 await authStore.append('JOURNAL_OPERATIONS',{id_operation:'OP-'+randomUUID(),id_user:user.id,action:'RESET_TEMPORARY_ACCESS',type_objet:'USER',id_objet:user.id,date_operation:now,resultat:'SUCCES',request_id:randomUUID(),details_non_sensibles:''})
 console.log(JSON.stringify({reset:true,persistenceConfirmed:true,oldSessionsRevoked:true,permissionsPreserved:true,temporaryAccessFile:file,expiresInHours:24,secretPrinted:false}))
}catch(error){console.log(JSON.stringify({reset:false,category:/^RESET_[A-Z_]+$/.test(error.message)?error.message:typeof error.code==='number'?error.code:'source-or-configuration'}));process.exitCode=1}
