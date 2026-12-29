import type { BracketGame } from './bracketTypes.ts'
import { buildGames } from './bracket.ts'
import type { SeasonFile } from './seasonFile.ts'

export type Season = SeasonFile & { games: BracketGame[] }

const files = import.meta.glob<SeasonFile>('./seasons/*.json', {
  eager: true,
  import: 'default',
})

/** Every season in `seasons/`, newest first. */
export const SEASONS: readonly Season[] = Object.values(files)
  .map((file) => ({ ...file, games: buildGames(file.matchups) }))
  .sort((a, b) => b.year - a.year)
