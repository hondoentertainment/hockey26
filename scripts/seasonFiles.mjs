import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = (year) => fileURLToPath(new URL(`../src/config/seasons/${year}.json`, import.meta.url))

export function readYear(arg) {
  const year = Number(arg)
  if (!Number.isInteger(year) || year < 2026 || year > 2100) {
    console.error(`Give the year the playoffs are played, such as 2027. Got: ${arg}`)
    process.exit(1)
  }
  return year
}

export const readSeason = (year) =>
  existsSync(path(year)) ? JSON.parse(readFileSync(path(year), 'utf8')) : null

export const writeSeason = (season) =>
  writeFileSync(path(season.year), JSON.stringify(season, null, 2) + '\n', 'utf8')
