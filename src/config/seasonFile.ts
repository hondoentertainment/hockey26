import type { Matchups } from './bracket.ts'
import type { Picks } from './bracketTypes.ts'

export type PoolPlayer = { id: string; name: string; picks: Picks }

/** Series wins for the first and second team shown in the matchup. */
export type SeriesScore = { topWins: number; bottomWins: number }

/** One `seasons/<year>.json`, where `year` is the spring the playoffs are played. */
export type SeasonFile = {
  year: number
  matchups: Matchups
  /** Winner of each decided series. Undecided series are left out. */
  results: Record<string, string>
  seriesScores: Record<string, SeriesScore>
  players: PoolPlayer[]
}
