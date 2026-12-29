/**
 * Updates `src/config/seasons/<year>.json` from the NHL. Creates it once the
 * NHL has set all eight first-round matchups, then fills in winners and series scores.
 *
 * Usage: npm run stats:update -- [YEAR]   (default: this year)
 * Exits 1 when the NHL can't be read. The file is left as it was.
 */
import { isSeasonOver, matchupsFromNhl, newSeason, updateSeason } from '../src/lib/updateSeason.ts'
import { readSeason, readYear, writeSeason } from './seasonFiles.mjs'

const year = readYear(process.argv[2] ?? new Date().getFullYear())
const current = readSeason(year)

if (current && isSeasonOver(current)) {
  console.log(`The ${year} playoffs are over. Nothing to update.`)
  process.exit(0)
}

let nhl
try {
  const res = await fetch(`https://api-web.nhle.com/v1/playoff-bracket/${year}`)
  if (!res.ok) throw new Error(`NHL answered ${res.status}`)
  nhl = await res.json()
  if (!Array.isArray(nhl?.series)) throw new Error('NHL answered without a series list')
} catch (err) {
  console.error(`Could not read the ${year} bracket: ${err.message}`)
  process.exit(1)
}

const matchups = matchupsFromNhl(nhl)
if (!current && !matchups) {
  console.log(`The ${year} first round is not set yet.`)
  process.exit(0)
}

const next = updateSeason(current ?? newSeason(year, matchups), nhl)
if (JSON.stringify(next) === JSON.stringify(current)) {
  console.log('No changes.')
} else {
  writeSeason(next)
  console.log(current ? `Updated ${year}.` : `Created the ${year} bracket. People can make picks now.`)
}
