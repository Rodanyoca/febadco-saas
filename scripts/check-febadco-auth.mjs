/* eslint-env node */
import nextEnv from '@next/env'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}})
let stage='configuration'
try{
 const id=(process.env.FEBADCO_USERS_SPREADSHEET_ID||process.env.FEBADCO_UTILISATEURS_SPREADSHEET_ID||'').trim()
 const secret=process.env.AUTH_SECRET||process.env.AUTH_SESSION_SECRET||process.env.SESSION_SECRET||''
 if(!id||secret.length<32)throw new Error('configuration')
 const {sheets,auth}=require('googleapis/build/src/apis/sheets')
 const client=sheets({version:'v4',auth:new auth.JWT({email:process.env.GOOGLE_CLIENT_EMAIL,key:(process.env.GOOGLE_PRIVATE_KEY||'').replace(/\\n/g,'\n'),scopes:['https://www.googleapis.com/auth/spreadsheets.readonly']})})
 stage='metadata'
 const meta=await client.spreadsheets.get({spreadsheetId:id,fields:'properties(title),sheets(properties(title,gridProperties(rowCount,columnCount)))'},{timeout:15000,retry:false})
 const sheetsMeta=meta.data.sheets.map(s=>s.properties)
 console.log(JSON.stringify({configured:true,titleContainsFebadco:/FEBADCO/i.test(meta.data.properties.title),sheets:sheetsMeta.map(s=>({name:s.title,rows:s.gridProperties.rowCount,columns:s.gridProperties.columnCount}))}))
 const ranges=sheetsMeta.map(s=>`'${s.title.replaceAll("'","''")}'!A1:AZ1`)
 stage='headers'
 const headers=await client.spreadsheets.values.batchGet({spreadsheetId:id,ranges},{timeout:15000,retry:false})
 console.log(JSON.stringify({headers:headers.data.valueRanges.map((r,i)=>({sheet:sheetsMeta[i].title,headers:r.values?.[0]||[]}))}))
 if(process.argv.includes('--accounts')){
  stage='account-counters'
  const fields=headers.data.valueRanges[sheetsMeta.findIndex(sheet=>sheet.title==='USERS')]?.values?.[0]||[]
  const cell=(row,name)=>String(row[fields.indexOf(name)]??'')
  const data=await client.spreadsheets.values.get({spreadsheetId:id,range:"'USERS'!A2:Z1000"},{timeout:15000,retry:false})
  const rows=(data.data.values||[]).filter(row=>row.some(value=>String(value).trim()))
  console.log(JSON.stringify({accounts:rows.length,active:rows.filter(row=>cell(row,'statut')==='ACTIF').length,activeSuperAdmins:rows.filter(row=>cell(row,'statut')==='ACTIF'&&cell(row,'est_super_admin').toUpperCase()==='TRUE').length,hashesSupported:rows.filter(row=>cell(row,'password_hash').startsWith('scrypt$v1$N=65536,r=8,p=1,l=64$')).length,plaintextPasswordRead:false}))
 }
}catch(error){console.log(JSON.stringify({ok:false,stage,category:String(error.code||'configuration-or-source').replace(/[^A-Z0-9_-]/gi,'').slice(0,45)}));process.exitCode=1}
