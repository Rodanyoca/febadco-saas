import type { Matrix } from "../../lib/febadco/read-client.ts"
import type { AthleteEditStore, AthleteEditBook, AthleteCell } from "../../lib/febadco/athlete-edit.ts"
export function athleteEditFixture() {
  const data: Record<string, Matrix> = {
    ATHLETES: [["numero_passeport", "date_affiliation", "id_athlete", "nom_complet", "id_sexe", "date_naissance", "statut", "telephone", "email", "id_bwf", "", "id_ligue", "lieu_naissance", "nationalite", "adresse"], [], ["PRIVATE-PASSPORT", "01/01/2026", "000001", "Athlète test", "S01", "2000-01-01", "ST01", "001234", "test@example.invalid", "000012", "", "01", "Ville test", "RDC", "Adresse test"], ["PRIVATE-OTHER", "2026-01-01", "1", "Autre athlète", "S02", "2001-01-01", "ST02", "", "", "", "", "1"]],
    SEXES: [["nom_sexe", "id_sexe"], ["Masculin", "S01"], ["Féminin", "S02"]],
    STATUTS_ACTEURS: [["id_statut_acteur", "nom_statut_acteur"], ["ST01", "Actif"], ["ST02", "Inactif"]],
    LIGUES: [["nom_ligue", "id_ligue"], ["Ligue test", "01"], ["Autre ligue", "1"]],
  }
  const reads: Array<{ book: AthleteEditBook; ranges: string[] }> = [], writes: AthleteCell[][] = []
  let failBook: AthleteEditBook | undefined, drop = false, failWrite = false
  const column = (letters: string) => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1
  function locate(range: string) {
    const parsed = range.match(/^'([^']+)'!([A-Z]+)(\d+)(?::([A-Z]+)(\d*)?)?$/)
    if (!parsed) throw new Error("Unsupported synthetic range")
    return { matrix: data[parsed[1]], index: column(parsed[2]), start: Number(parsed[3]) - 1, end: parsed[4] ? parsed[5] ? Number(parsed[5]) : data[parsed[1]].length : Number(parsed[3]) }
  }
  const store: AthleteEditStore = {
    async read(book, ranges) {
      reads.push({ book, ranges: [...ranges] })
      if (book === failBook) throw new Error("PRIVATE-SOURCE-ERROR")
      return Object.fromEntries(ranges.map(range => {
        if (range.endsWith("!1:1")) return [range, [data[range.split("'")[1]][0]]]
        const { matrix, index, start, end } = locate(range)
        return [range, matrix.slice(start, end).map(row => [row[index] ?? ""])]
      }))
    },
    async write(cells) {
      writes.push(cells)
      if (failWrite) throw Object.assign(new Error("PRIVATE-WRITE-ERROR"), { code: 403 })
      if (drop) return
      for (const update of cells) {
        const { matrix, start, index } = locate(update.range)
        if (index === 0 || matrix[0][index] === "id_athlete") throw new Error("Immutable or private field write")
        matrix[start][index] = update.values[0][0]
      }
    },
  }
  return { data, store, reads, writes, failSource(book?: AthleteEditBook) { failBook = book }, dropWrites(value: boolean) { drop = value }, rejectWrites(value: boolean) { failWrite = value } }
}
