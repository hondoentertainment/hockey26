/**
 * Adds people's entry links to a season. A second link with the same name replaces the first.
 *
 * Usage: npm run entries:add -- entries.txt     (one link per line)
 *        npm run entries:add -- "<link>" "<link>"
 */
import { existsSync, readFileSync } from 'node:fs'
import { buildGames } from '../src/config/bracket.ts'
import { addEntry, decodeEntry, entryYear } from '../src/lib/entryCode.ts'
import { readSeason, writeSeason } from './seasonFiles.mjs'

const links = process.argv
  .slice(2)
  .flatMap((arg) => (existsSync(arg) ? readFileSync(arg, 'utf8').split(/\r?\n/) : [arg]))
  .map((line) => line.trim())
  .filter(Boolean)

if (links.length === 0) {
  console.error('Give a file with one entry link per line, or the links themselves.')
  process.exit(1)
}

const seasons = new Map()
let rejected = 0
for (const link of links) {
  const year = entryYear(link)
  if (year && !seasons.has(year)) seasons.set(year, readSeason(year))
  const season = year && seasons.get(year)
  const entry = season && decodeEntry(link, buildGames(season.matchups))
  if (!entry) {
    console.error(`Not a valid entry link: ${link}`)
    rejected++
    continue
  }
  season.players = addEntry(season.players, entry)
  console.log(`${year}: ${entry.name}, champion ${entry.picks.g15}`)
}
for (const season of seasons.values()) if (season) writeSeason(season)
if (rejected) process.exit(1)
