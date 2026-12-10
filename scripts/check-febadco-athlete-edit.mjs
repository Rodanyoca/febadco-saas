/* eslint-env node */
import nextEnv from '@next/env'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
nextEnv.loadEnvConfig(process.cwd(),false,{info(){},error(){}})
try{
 const {sheets,auth}=require('googleapis/build/src/apis/sheets')
 const credential=new auth.JWT({email:process.env.GOOGLE_CLIENT_EMAIL,key:(process.env.GOOGLE_PRIVATE_KEY||'').replace(/\\n/g,'\n'),scopes:['https://www.googleapis.com/auth/spreadsheets.readonly','https://www.googleapis.com/auth/drive.metadata.readonly']})
 const client=sheets({version:'v4',auth:credential}),spreadsheetId=process.env.FEBADCO_ACTEURS_SPREADSHEET_ID
 const meta=await client.spreadsheets.get({spreadsheetId,fields:'properties(title),sheets(properties(title))'},{timeout:15000,retry:false})
 if(!/FEBADCO/i.test(meta.data.properties.title)||!meta.data.sheets.some(sheet=>sheet.properties.title==='ATHLETES'))throw new Error('ATHLETE_SCHEMA_INVALID')
 const header=await client.spreadsheets.values.get({spreadsheetId,range:"'ATHLETES'!1:1"},{timeout:15000,retry:false})
 console.log(JSON.stringify({febadco:true,headers:header.data.values?.[0]||[]}))
 const {drive}=require('googleapis/build/src/apis/drive')
 try{
  const permission=await drive({version:'v3',auth:credential}).files.get({fileId:spreadsheetId,fields:'capabilities(canEdit)',supportsAllDrives:true},{timeout:15000,retry:false})
  console.log(JSON.stringify({serviceAccountCanEdit:permission.data.capabilities?.canEdit===true,rowsChanged:0}))
 }catch(error){console.log(JSON.stringify({writeCapabilityUnknown:true,category:typeof error.code==='number'?error.code:'metadata-unavailable',rowsChanged:0}))}
 const refs=await client.spreadsheets.values.batchGet({spreadsheetId:process.env.FEBADCO_REFERENTIELS_SPREADSHEET_ID,ranges:["'SEXES'!1:1","'STATUTS_ACTEURS'!1:1"]},{timeout:15000,retry:false})
 console.log(JSON.stringify({referenceHeaders:(refs.data.valueRanges||[]).map(item=>item.values?.[0]||[])}))
}catch(error){console.log(JSON.stringify({ok:false,category:typeof error.code==='number'?error.code:'configuration-or-source'}));process.exitCode=1}
