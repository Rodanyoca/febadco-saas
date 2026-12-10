import "server-only"
import {readConfiguration,readGoogleCredentials,readTerritorialConfiguration,type Workbook} from "./config"
import {createReadClient} from "./read-client"
import {createCredentialClient} from "./credential-client"
import {requireBlock} from "./auth/server"
const getSheetsClient=createCredentialClient(()=>readGoogleCredentials(process.env),async config=>{
  const {sheets,auth:authClient}=await import("googleapis/build/src/apis/sheets")
  const auth=new authClient.JWT({email:config.email,key:config.privateKey,scopes:["https://www.googleapis.com/auth/spreadsheets.readonly"]})
  return sheets({version:"v4",auth})
})
const client=createReadClient(async(spreadsheetId,ranges)=>{
  const sheets=await getSheetsClient()
  const response=await sheets.spreadsheets.values.batchGet({spreadsheetId,ranges,fields:"valueRanges(values)"},{timeout:15000,retry:false})
  return (response.data.valueRanges??[]).map(value=>value.values??[])
})
export async function readFebadcoSheets(book:Workbook,ranges:string[]){
  await requireBlock(book==="activites"||book==="documents"?"AUT-ADM":"AUT-SPT")
  const config=readConfiguration(process.env)
  return client.read(config.books[book],ranges)
}
export async function readTerritorialSheets(ranges:string[]){
  await requireBlock("AUT-SPT")
  const config=readTerritorialConfiguration(process.env)
  return client.read(config.spreadsheetId,ranges)
}
