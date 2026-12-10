import "server-only"
import { readConfiguration, readGoogleCredentials, readTerritorialConfiguration } from "./config"
import { createCredentialClient } from "./credential-client"
import type { AthleteEditStore } from "./athlete-edit"

const getClient = createCredentialClient(() => readGoogleCredentials(process.env), async config => {
  const { sheets, auth } = await import("googleapis/build/src/apis/sheets/index.js")
  return sheets({ version: "v4", auth: new auth.JWT({ email: config.email, key: config.privateKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] }) })
})
const options = { timeout: 15000, retry: false }
export function createAthleteEditStore(): AthleteEditStore {
  const config = readConfiguration(process.env)
  return {
    async read(book, ranges) {
      const spreadsheetId = book === "territoire" ? readTerritorialConfiguration(process.env).spreadsheetId : config.books[book]
      const result = await (await getClient()).spreadsheets.values.batchGet({ spreadsheetId, ranges, fields: "valueRanges(values)" }, options)
      if (result.data.valueRanges?.length !== ranges.length) throw new Error("ATHLETE_SOURCE_INCOMPLETE")
      return Object.fromEntries(ranges.map((range, i) => [range, result.data.valueRanges![i].values || []]))
    },
    async write(data) {
      await (await getClient()).spreadsheets.values.batchUpdate({ spreadsheetId: config.books.acteurs, requestBody: { valueInputOption: "RAW", data } }, options)
    },
  }
}
