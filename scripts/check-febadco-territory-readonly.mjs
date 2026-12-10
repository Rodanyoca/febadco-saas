/* eslint-env node */
import nextEnv from '@next/env'
import {readTerritorialConfiguration} from '../lib/febadco/config.ts'
import {territoryKinds,loadTerritory} from '../lib/febadco/territory-domain.ts'
import {planProjection} from '../lib/febadco/actors-domain.ts'
nextEnv.loadEnvConfig(process.cwd())
async function main(){
  const config=readTerritorialConfiguration(process.env)
  const {sheets,auth:authClient}=await import('googleapis/build/src/apis/sheets/index.js')
  const auth=new authClient.JWT({email:config.email,key:config.privateKey,scopes:['https://www.googleapis.com/auth/spreadsheets.readonly']})
  const api=sheets({version:'v4',auth})
  const metadata=await api.spreadsheets.get({spreadsheetId:config.spreadsheetId,fields:'properties(title),sheets(properties(title))'},{timeout:15000,retry:false})
  if(!metadata.data.properties?.title?.includes('FEBADCO'))throw new Error('WRONG_FEDERATION')
  const configs=[...Object.values(territoryKinds),
    {sheet:'PROVINCES',id:'id_province',name:'nom_province',fields:[]},
    {sheet:'RESPONSABLES',id:'id_responsable',name:'nom_complet',fields:['type_entite','id_entite','fonction','telephone','email','statut']},
  ]
  if(configs.some(config=>!metadata.data.sheets?.some(sheet=>sheet.properties?.title===config.sheet)))throw new Error('MISSING_SHEETS')
  const ranges=configs.map(config=>`'${config.sheet}'!1:1`)
  const result=await api.spreadsheets.values.batchGet({spreadsheetId:config.spreadsheetId,ranges,fields:'valueRanges(values)'},{timeout:15000,retry:false})
  for(const [index,config] of configs.entries())planProjection({sheet:config.sheet,required:[config.id,config.name,...config.fields],optional:[]},result.data.valueRanges?.[index]?.values??[])
  if(process.argv.includes('--data')){
    let reads=2
    const data=await loadTerritory(async ranges=>{
      reads++
      const response=await api.spreadsheets.values.batchGet({spreadsheetId:config.spreadsheetId,ranges,fields:'valueRanges(values)'},{timeout:15000,retry:false})
      return Object.fromEntries(ranges.map((range,index)=>[range,response.data.valueRanges?.[index]?.values??[]]))
    })
    if(data.provinceSource!=='ready'||data.responsibleSource!=='ready')throw new Error('SUPPLEMENTARY_SOURCE_UNAVAILABLE')
    const ligues=data.records.ligues
    const resolved=ligues.filter(row=>row.fields.id_province&&row.provinceName&&!row.provinceName.startsWith('Province introuvable')).length
    console.log(JSON.stringify({territoire:'OK',feuilles:configs.length,lecturesGoogle:reads,ligues:ligues.length,provincesResolues:resolved,responsablesActifs:Object.values(data.records).flat().reduce((count,row)=>count+(row.responsiblePeople?.length??0),0),anomalies:data.anomalies,ecritures:0}))
    if(resolved!==ligues.filter(row=>row.fields.id_province).length)throw new Error('UNRESOLVED_PROVINCE')
  }else console.log(JSON.stringify({territoire:'OK',feuilles:configs.length,lecturesGoogle:2,lignesMetierLues:0,ecritures:0}))
}
main().catch(error=>{
  const known=String(error?.message??'').match(/^Configuration manquante : [A-Z_]+$/)?.[0]
  console.error(known??'Contrôle territorial impossible : accès ou schéma à vérifier. Aucune donnée privée affichée.')
  process.exitCode=1
})
