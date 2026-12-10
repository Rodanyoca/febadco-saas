import test from "node:test"
import assert from "node:assert/strict"
// @ts-expect-error Explicit extension required by the Node test runner.
import { loadTerritory, validateTerritoryInput } from "./territory-domain.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { readTerritorialConfiguration } from "./config.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { territoryResponse, rejectTerritoryWrite } from "./territory-http.ts"
import type { Matrix } from "./read-client.ts"

function fixture() {
  // Reordered headers and extra unsupported column ensure mapping never uses reference positions.
  const sheets: Record<string, Matrix> = {
    PROVINCES: [["nom_province", "id_province", "observations"], ["KINSHASA", "001", ""]],
    RESPONSABLES: [["nom_complet", "id_responsable", "id_entite", "type_entite", "fonction", "telephone", "email", "statut"]],
    LIGUES: [["nom_ligue", "statut", "id_ligue", "id_province", "pseudo_ligue", "email_ligue", "observations"], ["Ligue test", "ACTIF", "01", "001", "LT", "", ""]],
    ENTENTES: [["code_entente", "nom_entente", "id_entente", "pseudo_entente", "id_ligue", "id_ville", "email_entente", "statut", "observations"], ["001", "Entente test", "01001", "ET", "01", "0001", "", "ACTIF", ""]],
    CLUBS: [["nom_club", "id_club", "id_categorie", "id_sexe", "date_affiliation", "id_ville", "id_entente", "id_ligue", "statut", "observations", "unused"], ["Club test", "000001", "001", "SEX001", "2026-12-08", "0001", "01001", "01", "ACTIF", "", "NE_PAS_CHARGER"]],
  }
  const calls: string[][] = []
  const read = async (ranges: string[]) => {
    calls.push(ranges)
    return Object.fromEntries(ranges.map(range => {
      const name = range.split("'")[1], matrix = sheets[name]
      assert.ok(matrix, `Source inattendue : ${range}`)
      if (range.endsWith("1:1")) return [range, [matrix[0]]]
      const letters = range.split("!")[1].split("2:")[0]
      const column = [...letters].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1
      return [range, matrix.slice(1).map(row => [row[column] ?? ""])]
    }))
  }
  return { sheets, calls, read }
}

test("configuration dédiée, aucune dépendance autre bloc ni fallback", () => {
  const env = { GOOGLE_CLIENT_EMAIL: "service@test.invalid", GOOGLE_PRIVATE_KEY: "TEST\\nKEY", FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID: "territoire-test" }
  assert.equal(readTerritorialConfiguration(env).spreadsheetId, "territoire-test")
  assert.equal(readTerritorialConfiguration(env).privateKey, "TEST\nKEY")
  assert.throws(() => readTerritorialConfiguration({ ...env, FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID: "", FEBADCO_ACTEURS_SPREADSHEET_ID: "autre" }), /FEBADCO_STRUCTURE/)
  assert.throws(() => readTerritorialConfiguration({ ...env, GOOGLE_PRIVATE_KEY: "" }), /GOOGLE_PRIVATE_KEY/)
})
test("trois feuilles, projection groupée, zéros et hiérarchie résolue", async () => {
  const f = fixture(), data = await loadTerritory(f.read)
  assert.equal(f.calls.length, 6)
  assert.equal(data.records.ligues[0].id, "01")
  assert.equal(data.records.ententes[0].fields.code_entente, "001")
  assert.equal(data.records.clubs[0].id, "000001")
  assert.equal(data.records.clubs[0].parentName, "Entente test")
  assert.equal(data.records.clubs[0].leagueName, "Ligue test")
  assert.equal(data.anomalies, 0)
  assert.ok(!JSON.stringify(data).includes("NE_PAS_CHARGER"))
  assert.ok(f.calls.flat().every(range => !range.includes("ACTEUR")))
})
test("parent absent, orphelin et ligue contradictoire restent explicites", async () => {
  const f = fixture()
  f.sheets.CLUBS[1][7] = "99"
  let data = await loadTerritory(f.read)
  assert.equal(data.records.clubs[0].leagueName, "Ligue test")
  assert.equal(data.records.clubs[0].issues.length, 1)
  f.sheets.CLUBS[1][6] = "INCONNU"
  data = await loadTerritory(f.read)
  assert.match(data.records.clubs[0].parentName, /introuvable/)
  assert.match(data.records.clubs[0].leagueName, /Indéterminée/)
  f.sheets.CLUBS[1][6] = ""
  assert.equal((await loadTerritory(f.read)).records.clubs[0].parentName, "Non renseigné")
})

test("province résolue par identifiant exact, en-têtes réordonnés et source absente explicite", async () => {
  const f = fixture()
  let data = await loadTerritory(f.read)
  assert.equal(data.provinceSource, "ready")
  assert.equal(data.records.ligues[0].provinceName, "KINSHASA")
  assert.equal(data.records.ligues[0].fields.id_province, "001")
  f.sheets.PROVINCES.push(["AUTRE NOM", "001", ""])
  data = await loadTerritory(f.read)
  assert.match(data.records.ligues[0].provinceName!, /ambiguë/)
  delete f.sheets.PROVINCES
  data = await loadTerritory(f.read)
  assert.equal(data.provinceSource, "unavailable")
  assert.equal(data.records.ligues.length, 1)
  assert.equal(data.responsibleSource, "ready")
})

test("responsables : désignation active, type et structure exacts, doublons et orphelins exclus", async () => {
  const f = fixture()
  const person = (id: string, target = "01", kind = "LIGUE", status = "ACTIF") => ["Responsable test", id, target, kind, "Président", "000000", "test@example.invalid", status]
  f.sheets.RESPONSABLES.push(person("R001"), person("R002", "01001", "ENTENTE"), person("R003", "01", "LIGUE", "INACTIF"), person("R004", "absent"), person("R005"), person("R005"))
  let data = await loadTerritory(f.read)
  assert.equal(data.responsibleSource, "ready")
  assert.deepEqual(data.records.ligues[0].responsiblePeople?.map(row => row.id), ["R001"])
  assert.deepEqual(data.records.ententes[0].responsiblePeople?.map(row => row.id), ["R002"])
  assert.equal(data.records.clubs[0].responsiblePeople, undefined)
  assert.equal(data.anomalies, 3)
  f.sheets.RESPONSABLES[0][0] = "ancien_nom"
  data = await loadTerritory(f.read)
  assert.equal(data.responsibleSource, "unavailable")
  assert.equal(data.provinceSource, "ready")
  assert.equal(data.records.ligues.length, 1)
})
test("tous les doublons exclus, ligne vide et données sans identifiant", async () => {
  const f = fixture()
  f.sheets.LIGUES.push([...f.sheets.LIGUES[1]], ["Sans identifiant"], [])
  const data = await loadTerritory(f.read)
  assert.equal(data.records.ligues.length, 0)
  assert.equal(data.anomalies, 3)
  assert.match(data.records.ententes[0].parentName, /introuvable/)
})
test("vide réel distinct du schéma incompatible, de la réponse incomplète et de la panne", async () => {
  const f = fixture()
  for (const key of Object.keys(f.sheets)) f.sheets[key] = [f.sheets[key][0]]
  assert.deepEqual((await loadTerritory(f.read)).records, { ligues: [], ententes: [], clubs: [] })
  f.sheets.CLUBS[0][6] = "ancien_parent"
  await assert.rejects(loadTerritory(f.read), /SCHEMA_INCOMPATIBLE/)
  await assert.rejects(loadTerritory(async () => { throw new Error("GOOGLE_FAILURE") }))
  const other = fixture()
  await assert.rejects(loadTerritory(async ranges => { const data = await other.read(ranges); if (!ranges[0].endsWith("1:1")) delete data[ranges[0]]; return data }), /SOURCE_INCOMPLETE/)
})
test("validation des références, immutabilité et cohérence du parent", async () => {
  const data = await loadTerritory(fixture().read), club = data.records.clubs[0]
  assert.deepEqual(validateTerritoryInput("clubs", club.fields, data, club), {})
  assert.ok(validateTerritoryInput("clubs", { ...club.fields, id_entente: "inconnu" }, data).id_entente)
  assert.ok(validateTerritoryInput("clubs", { ...club.fields, id_ligue: "99" }, data).id_ligue)
  assert.ok(validateTerritoryInput("clubs", { ...club.fields, id_club: "nouveau" }, data, club).id_club)
  assert.ok(validateTerritoryInput("clubs", { ...club.fields, date_affiliation: "31/02/2026" }, data).date_affiliation)
  assert.deepEqual(validateTerritoryInput("clubs", { ...club.fields, date_affiliation: "" }, data), {})
  data.records.ententes[0].status = "INACTIF"
  assert.ok(validateTerritoryInput("clubs", club.fields, data).id_entente)
})
test("API : lecture, introuvable, panne 503 sans liste vide ni erreur brute", async () => {
  assert.equal((await territoryResponse("clubs", fixture().read)).status, 200)
  assert.equal((await territoryResponse("clubs", fixture().read, "000001")).status, 200)
  assert.equal((await territoryResponse("clubs", fixture().read, "absent")).status, 404)
  const failed = await territoryResponse("clubs", async () => { throw new Error("SECRET GOOGLE ERROR") })
  assert.equal(failed.status, 503)
  assert.ok(!(await failed.text()).includes("SECRET"))
})
test("écritures refusées côté serveur, même sans proxy et lors de doubles tentatives", async () => {
  const responses = await Promise.all(Array.from({ length: 2 }, () => rejectTerritoryWrite()))
  for (const response of responses) { assert.equal(response.status, 409); assert.match(await response.text(), /verrouillées/); assert.equal(response.headers.get("Cache-Control"), "private, no-store") }
})
