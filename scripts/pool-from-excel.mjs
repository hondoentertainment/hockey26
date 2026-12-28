/**
 * Reads a pool workbook laid out like `Hockey Tracking.xlsx` into
 * `src/config/seasons/<year>.json`, keeping any results already there.
 *
 * Row 1 has the headers Number, Name, 1A-1H, 2A-2D, 3A, 3B, 4. Row 2 has the
 * first-round matchups ("COL vs LAK"). Each row after that is one person's picks.
 *
 * Usage: npm run pool:from-excel -- YEAR [file.xlsx]
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { newSeason } from '../src/lib/updateSeason.ts'
import { readSeason, readYear, writeSeason } from './seasonFiles.mjs'

const COLUMNS = ['1A', '1B', '1C', '1D', '1E', '1F', '1G', '1H', '2A', '2B', '2C', '2D', '3A', '3B', '4']

const year = readYear(process.argv[2])
const file = process.argv[3] ?? fileURLToPath(new URL('../Hockey Tracking.xlsx', import.meta.url))
const workbook = XLSX.read(readFileSync(file), { type: 'buffer' })
const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: null })
const text = (cell) => (cell == null ? '' : String(cell).trim())

const headers = rows[0].map(text)
const columnOf = COLUMNS.map((name) => {
  const i = headers.findIndex((h, c) => c > 1 && (h === name || (name === '3A' && h.startsWith('3A'))))
  if (i < 0) throw new Error(`No "${name}" column. Headers: ${headers.join(', ')}`)
  return i
})

const pairs = columnOf.slice(0, 8).map((c) => {
  const m = text(rows[1][c]).match(/^([A-Za-z]{2,4})\s+vs\.?\s*([A-Za-z]{2,4})$/i)
  if (!m) throw new Error(`Not a matchup: "${text(rows[1][c])}"`)
  return [m[1].toUpperCase(), m[2].toUpperCase()]
})

const players = rows
  .slice(2)
  .filter((row) => text(row[1]) && text(row[1]) !== 'Name')
  .map((row, i) => ({
    id: text(row[0]) || `row-${i + 3}`,
    name: text(row[1]),
    picks: Object.fromEntries(columnOf.map((c, g) => [`g${g + 1}`, text(row[c]).toUpperCase() || null])),
  }))

const teams = new Set(pairs.flat())
const typos = players.flatMap((p) =>
  Object.entries(p.picks)
    .filter(([, pick]) => pick && !teams.has(pick))
    .map(([game, pick]) => `${p.name}, ${COLUMNS[Number(game.slice(1)) - 1]}: "${pick}"`),
)
if (typos.length) {
  console.error(`Fix these picks in the workbook first. They aren't teams in this bracket:\n${typos.join('\n')}`)
  process.exit(1)
}

const matchups = { left: pairs.slice(0, 4), right: pairs.slice(4) }
writeSeason({ ...(readSeason(year) ?? newSeason(year, matchups)), matchups, players })
console.log(`${year}: ${players.length} people`)
