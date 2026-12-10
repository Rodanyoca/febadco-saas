import { readGoogleCredentials } from "../config"
import { createCredentialClient } from "../credential-client"
import { authConfiguration } from "./config"
import { authTable, type AuthSheet, type AuthStore, type AuthTable } from "./schema"

const getClient = createCredentialClient(() => readGoogleCredentials(process.env), async config => {
  const { sheets, auth } = await import("googleapis/build/src/apis/sheets/index.js")
  return sheets({ version: "v4", auth: new auth.JWT({ email: config.email, key: config.privateKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] }) })
})
const options = { timeout: 15000, retry: false }
const columns: Record<AuthSheet, string> = { USERS: "M", USER_AUTORISATIONS: "F", AUTH_TENTATIVES: "F", JOURNAL_OPERATIONS: "I" }
const pending = new Map<string, Promise<Partial<Record<AuthSheet, AuthTable>>>>()

async function read(names: AuthSheet[]) {
  const spreadsheetId = authConfiguration().spreadsheetId, sorted = [...new Set(names)].sort(), key = JSON.stringify([spreadsheetId, sorted])
  const current = pending.get(key)
  if (current) return current
  const work = (async () => {
    const client = await getClient()
    // Whole used columns are limited to the inspected auth schema, never an arbitrary workbook.
    const result = await client.spreadsheets.values.batchGet({ spreadsheetId, ranges: sorted.map(name => `'${name}'!A:${columns[name]}`), fields: "valueRanges(values)" }, options)
    if (result.data.valueRanges?.length !== sorted.length) throw new Error("AUTH_SOURCE_INCOMPLETE")
    return Object.fromEntries(sorted.map((name, i) => [name, authTable(name, result.data.valueRanges![i].values || [])]))
  })().finally(() => pending.delete(key))
  pending.set(key, work)
  return work
}

function column(index: number) { let name = ""; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name; return name }
export const authStore: AuthStore = {
  read,
  async append(name, row) {
    const client = await getClient(), spreadsheetId = authConfiguration().spreadsheetId
    const header = await client.spreadsheets.values.get({ spreadsheetId, range: `'${name}'!A1:${columns[name]}1` }, options)
    const table = authTable(name, header.data.values || [])
    if (Object.keys(row).some(field => !table.headers.includes(field))) throw new Error("AUTH_SCHEMA_INVALID")
    const values = table.headers.map(header => row[header] ?? "")
    const result = await client.spreadsheets.values.append({ spreadsheetId, range: `'${name}'!A:${columns[name]}`, valueInputOption: "RAW", insertDataOption: "INSERT_ROWS", requestBody: { values: [values] } }, options)
    const range = result.data.updates?.updatedRange
    if (!range) throw new Error("AUTH_WRITE_UNCONFIRMED")
    const confirmed = await client.spreadsheets.values.get({ spreadsheetId, range }, options)
    if (values.some((value, i) => String(confirmed.data.values?.[0]?.[i] ?? "") !== value)) throw new Error("AUTH_WRITE_UNCONFIRMED")
  },
  async updateUser(id, updates, expected = {}) {
    const table = (await read(["USERS"])).USERS!, matches = table.rows.flatMap((row, i) => row.id_user === id ? [i] : [])
    if (matches.length !== 1 || Object.keys(updates).some(field => field === "id_user" || !table.headers.includes(field))) throw new Error("AUTH_USER_CONFLICT")
    const row = table.rows[matches[0]]
    if (Object.entries(expected).some(([field, value]) => row[field] !== value)) throw new Error("AUTH_USER_CONFLICT")
    // Blank sheet rows must not shift the physical update target.
    const client = await getClient(), spreadsheetId = authConfiguration().spreadsheetId
    const ids = await client.spreadsheets.values.get({ spreadsheetId, range: `'USERS'!${column(table.headers.indexOf("id_user"))}2:${column(table.headers.indexOf("id_user"))}` }, options)
    const positions = (ids.data.values || []).flatMap((value, i) => String(value[0] ?? "") === id ? [i + 2] : [])
    if (positions.length !== 1) throw new Error("AUTH_USER_CONFLICT")
    const data = Object.entries(updates).map(([field, value]) => ({ range: `'USERS'!${column(table.headers.indexOf(field))}${positions[0]}`, values: [[value]] }))
    await client.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: "RAW", data } }, options)
    const confirmed = await client.spreadsheets.values.batchGet({ spreadsheetId, ranges: data.map(cell => cell.range) }, options)
    if (Object.values(updates).some((value, i) => String(confirmed.data.valueRanges?.[i]?.values?.[0]?.[0] ?? "") !== value)) throw new Error("AUTH_WRITE_UNCONFIRMED")
  },
}
