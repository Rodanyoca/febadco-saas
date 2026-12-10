/* eslint-env node */
import fs from 'node:fs'
import nextEnv from '@next/env'
import {createSessionToken} from '../lib/febadco/auth/session-token.ts'
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}})
const secret=process.env.AUTH_SECRET||process.env.AUTH_SESSION_SECRET||process.env.SESSION_SECRET
const token=await createSessionToken({idUser:'SYNTHETIC-NO-SUCH-USER',sessionVersion:1,secret})
const log='.next/dev/logs/next-development.log',before=fs.readFileSync(log,'utf8').length
const response=await fetch('http://localhost:3006/',{redirect:'manual',headers:{Cookie:'febadco_session='+token},signal:AbortSignal.timeout(60000)})
await response.text()
await new Promise(resolve=>setTimeout(resolve,500))
const added=fs.readFileSync(log,'utf8').slice(before)
const errors=(added.match(/Error: SESSION/g)||[]).length
const result={status:response.status,redirectToLogin:(response.headers.get('location')||'').endsWith('/login'),unhandledSessionErrors:errors}
fs.mkdirSync('docs/performance/auth',{recursive:true})
fs.writeFileSync('docs/performance/auth/session-redirect.json',JSON.stringify(result,null,2)+'\n')
console.log(JSON.stringify(result))
process.exitCode=errors||response.status!==307||!(response.headers.get('location')||'').endsWith('/login')?1:0
