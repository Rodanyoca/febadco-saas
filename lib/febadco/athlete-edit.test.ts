import test from "node:test"
import assert from "node:assert/strict"
// @ts-expect-error Explicit extension required by the Node test runner.
import { athleteEditFixture } from "../../tests/helpers/febadco-athlete-edit.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { loadAthleteEditor, loadAthleteEditors, readAthleteSnapshot, updateAthlete, AthleteEditFailure } from "./athlete-edit.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { athleteEditorGet, athleteEditorPatch } from "./athlete-edit-http.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { AuthFailure } from "./auth/service.ts"
const isStatus = (status: number) => (error: unknown) => error instanceof AthleteEditFailure && error.status === status
const request = (payload: unknown, origin = "http://localhost:3006") => new Request("http://localhost:3006/api/febadco/actors/athletes/000001", { method: "PATCH", headers: { Origin: origin, Host: "localhost:3006", "Content-Type": "application/json" }, body: JSON.stringify(payload) })

test("formulaire réel : en-têtes réordonnés, ligne vide, références et identifiants en chaînes", async () => {
  const f = athleteEditFixture(), data = await loadAthleteEditor(f.store, "000001")
  assert.equal(data.id, "000001"); assert.equal(data.values.id_bwf, "000012"); assert.equal(data.values.id_ligue, "01")
  assert.equal(data.values.statut, "ST01"); assert.equal(data.values.date_affiliation, "01/01/2026")
  assert.equal(data.options.leagues[0].value, "01"); assert.equal(data.referencesReady, true)
  assert.equal(data.fields.includes("observations"), false)
  assert.ok(!JSON.stringify(data).includes("PRIVATE"))
  assert.ok(!f.reads.filter(call => call.book === "acteurs").flatMap(call => call.ranges).some(range => /!A\d/.test(range)))
})
test("écriture ciblée persistée et relue, aucun changement d'ID/passeport/affiliation implicite", async () => {
  const f = athleteEditFixture(), before = structuredClone(f.data.ATHLETES), snapshot = await readAthleteSnapshot(f.store, "000001")
  const saved = await updateAthlete(f.store, "000001", { revision: snapshot.revision, values: { nom_complet: "Nouveau nom", telephone: "000987" } })
  assert.equal(saved.values.nom_complet, "Nouveau nom"); assert.equal(saved.values.telephone, "000987")
  assert.equal(f.writes.length, 1); assert.equal(f.writes[0].length, 2)
  assert.equal(f.data.ATHLETES[2][2], "000001"); assert.equal(f.data.ATHLETES[2][0], before[2][0])
  assert.equal(f.data.ATHLETES[2][1], before[2][1]); assert.deepEqual(f.data.ATHLETES[3], before[3])
  assert.equal((await loadAthleteEditor(f.store, "000001")).values.nom_complet, "Nouveau nom")
})
test("dates compactes, vide conservé et rattachement administratif explicite", async () => {
  const f = athleteEditFixture(), snapshot = await readAthleteSnapshot(f.store, "000001")
  const saved = await updateAthlete(f.store, "000001", { revision: snapshot.revision, values: { date_naissance: "29022000", date_affiliation: "", id_ligue: "1" } })
  assert.equal(saved.values.date_naissance, "2000-02-29"); assert.equal(saved.values.date_affiliation, ""); assert.equal(saved.values.id_ligue, "1")
  assert.equal(f.data.ATHLETES[2][2], "000001")
})
test("date invalide/future, référence inconnue, champ privé/identifiant et champ absent refusés", async () => {
  for (const values of [{ date_naissance: "31022000" }, { date_naissance: "01/01/2099" }, { id_ligue: "001" }, { id_sexe: "UNKNOWN" }, { statut: "UNKNOWN" }, { email: "invalid" }, { nom_complet: " " }, { id_athlete: "NEW" }, { numero_passeport: "NEW" }, { observations: "Champ absent" }]) {
    const f = athleteEditFixture(), snapshot = await readAthleteSnapshot(f.store, "000001")
    await assert.rejects(updateAthlete(f.store, "000001", { revision: snapshot.revision, values }), isStatus(400))
    assert.equal(f.writes.length, 0)
  }
})
test("conflit d'édition : aucune écriture ni écrasement de changement concurrent", async () => {
  const f = athleteEditFixture(), snapshot = await readAthleteSnapshot(f.store, "000001")
  f.data.ATHLETES[2][3] = "Modification concurrente"
  await assert.rejects(updateAthlete(f.store, "000001", { revision: snapshot.revision, values: { nom_complet: "Écrasement" } }), isStatus(409))
  assert.equal(f.writes.length, 0); assert.equal(f.data.ATHLETES[2][3], "Modification concurrente")
})
test("déplacement d'une ligne entre ouverture et sauvegarde : ID stable retrouvé", async () => {
  const f = athleteEditFixture(), snapshot = await readAthleteSnapshot(f.store, "000001")
  f.data.ATHLETES.splice(1, 0, [])
  await updateAthlete(f.store, "000001", { revision: snapshot.revision, values: { nom_complet: "Après déplacement" } })
  assert.equal(f.data.ATHLETES[3][2], "000001"); assert.equal(f.data.ATHLETES[3][3], "Après déplacement")
  assert.ok(f.writes[0][0].range.endsWith("D4"))
})
test("absence, doublons et schéma ambigu ne sélectionnent jamais une autre ligne", async () => {
  const f = athleteEditFixture()
  await assert.rejects(readAthleteSnapshot(f.store, "absent"), isStatus(404))
  f.data.ATHLETES[3][2] = "000001"
  await assert.rejects(readAthleteSnapshot(f.store, "000001"), isStatus(409))
  f.data.ATHLETES[0].push("nom_complet")
  await assert.rejects(readAthleteSnapshot(f.store, "000001"))
})
test("référence indisponible : texte modifiable, changement de référence non inventé", async () => {
  const f = athleteEditFixture(); f.failSource("referentiel")
  const data = await loadAthleteEditor(f.store, "000001")
  assert.equal(data.referencesReady, false)
  await updateAthlete(f.store, "000001", { revision: data.revision, values: { nom_complet: "Texte modifié" } })
  assert.equal(f.data.ATHLETES[2][6], "ST01")
})
test("absence de persistance : aucun succès simulé", async () => {
  const f = athleteEditFixture(), snapshot = await readAthleteSnapshot(f.store, "000001"); f.dropWrites(true)
  await assert.rejects(updateAthlete(f.store, "000001", { revision: snapshot.revision, values: { telephone: "00000" } }), isStatus(503))
  assert.equal(f.data.ATHLETES[2][7], "001234")
})
test("API : authentification/écriture/CSRF contrôlés avant toute lecture", async () => {
  for (const status of [401, 403]) {
    const f = athleteEditFixture(), deps = { authorize: async () => { throw new AuthFailure(status === 401 ? "SESSION" : "FORBIDDEN", status) }, store: () => f.store }
    assert.equal((await athleteEditorGet("000001", deps)).status, status)
    assert.equal((await athleteEditorPatch(request({}), "000001", deps)).status, status)
    assert.equal(f.reads.length, 0)
  }
  const f = athleteEditFixture(), deps = { authorize: async () => ({ id: "TEST-ADMIN" }), store: () => f.store }
  assert.equal((await athleteEditorPatch(request({}, "https://foreign.invalid"), "000001", deps)).status, 403)
  assert.equal(f.reads.length, 0)
})
test("API : relecture et audit des noms des champs seulement, erreurs source non exposées", async () => {
  const f = athleteEditFixture(), audited: string[][] = [], deps = { authorize: async () => ({ id: "TEST-ADMIN" }), store: () => f.store, audit: async (_user: string, _id: string, fields: string[]) => { audited.push(fields) } }
  const data = await loadAthleteEditor(f.store, "000001")
  const response = await athleteEditorPatch(request({ revision: data.revision, values: { nom_complet: "Modifié" } }), "000001", deps)
  assert.equal(response.status, 200); assert.equal((await response.json()).ok, true); assert.deepEqual(audited, [["nom_complet"]])
  const current = await loadAthleteEditor(f.store, "000001"); f.rejectWrites(true)
  const failed = await athleteEditorPatch(request({ revision: current.revision, values: { nom_complet: "NON PERSISTÉ" } }), "000001", deps)
  assert.equal(failed.status, 503); assert.ok(!(await failed.text()).includes("PRIVATE"))
})

 test("page : preparation groupee des formulaires, revision identique, aucun passeport", async () => {
  const f = athleteEditFixture(), editors = await loadAthleteEditors(f.store)
  assert.equal(Object.keys(editors).length, 2)
  assert.equal(f.reads.filter(call => call.book === "acteurs").length, 2)
  assert.ok(!JSON.stringify(editors).includes("PRIVATE"))
  assert.deepEqual(editors["000001"], await loadAthleteEditor(f.store, "000001"))
  assert.equal(editors["1"].id, "1")
  const saved = await updateAthlete(f.store, "000001", { revision: editors["000001"].revision, values: { nom_complet: "Edition sans chargement" } })
  assert.equal(saved.values.nom_complet, "Edition sans chargement")
})
