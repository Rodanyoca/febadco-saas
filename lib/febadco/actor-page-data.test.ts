import test from "node:test"
import assert from "node:assert/strict"
// @ts-expect-error Explicit extension required by the Node test runner.
import { createPageReadScope } from "./page-read-scope.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { loadActorPageData, expandAthleteEditors } from "./actor-page-data.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { loadAthleteEditors } from "./athlete-edit.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { selectAthleteEditor } from "./athlete-edit-fields.ts"
// @ts-expect-error Explicit extension required by the Node test runner.
import { athleteEditFixture } from "../../tests/helpers/febadco-athlete-edit.ts"

test("page : six batchs, aucune plage relue et représentation compacte sans perte", async () => {
  const f = athleteEditFixture(), page = await loadActorPageData("athletes", f.store.read, true)
  assert.equal(f.reads.length, 6)
  const keys = f.reads.flatMap(call => call.ranges.map(range => `${call.book}:${range}`))
  assert.equal(new Set(keys).size, keys.length)
  assert.deepEqual(expandAthleteEditors(page.editors), await loadAthleteEditors(f.store))
  assert.deepEqual(selectAthleteEditor(page.editors, "000001"), expandAthleteEditors(page.editors)["000001"])
  assert.equal(selectAthleteEditor(page.editors, "absent"), undefined)
  assert.equal(page.actors[0].id, "000001"); assert.equal(page.actors[1].id, "1")
  assert.ok(!JSON.stringify(page).includes("PRIVATE")); assert.equal(f.writes.length, 0)
})

test("lecture seule : pas de chargement des coordonnées ou formulaires", async () => {
  const f = athleteEditFixture(), page = await loadActorPageData("athletes", f.store.read, false)
  assert.equal(page.editors, undefined)
  assert.ok(!f.reads.flatMap(call => call.ranges).some(range => /!H2:H|!I2:I|!O2:O/.test(range)))
  assert.equal(f.writes.length, 0)
})

test("portée page : fusion concurrence/recouvrement, isolation classeurs et nouveau rendu frais", async () => {
  let value = "old", count = 0
  const source = async (_book: string, ranges: string[]) => { count++; return Object.fromEntries(ranges.map(range => [range, [[value]]])) }
  const read = createPageReadScope(source)
  const [a,b] = await Promise.all([read("acteurs", ["A", "B"]), read("acteurs", ["B", "C"])])
  assert.equal(count, 1); assert.deepEqual(a.B, b.B)
  value = "new"
  assert.deepEqual((await read("acteurs", ["A"])).A, [["old"]])
  assert.deepEqual((await read("territoire", ["A"])).A, [["new"]])
  assert.deepEqual((await createPageReadScope(source)("acteurs", ["A"])).A, [["new"]])
  assert.equal(count, 3)
})

test("erreur source : pas de succès partiel ni rejet non géré, nouvelle tentative possible", async () => {
  let attempts = 0
  const read = createPageReadScope(async (_book,ranges) => {
    if (++attempts === 1) throw new Error("UNAVAILABLE")
    return Object.fromEntries(ranges.map(range => [range, [["ok"]]]))
  })
  const first = await Promise.allSettled([read("acteurs", ["A", "B"]), read("acteurs", ["B"])])
  assert.ok(first.every(result => result.status === "rejected"))
  assert.deepEqual((await read("acteurs", ["A"])).A, [["ok"]]); assert.equal(attempts, 2)
  await assert.rejects(createPageReadScope(async () => ({}))("acteurs", ["missing"]), /SOURCE_INCOMPLETE/)
})
