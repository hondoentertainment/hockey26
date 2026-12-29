import { buildGames, type Matchups } from '../config/bracket.ts'
import type { SeasonFile } from '../config/seasonFile.ts'
import { getSlotTeams } from './bracketResolve.ts'
import { normalizePoolAbbr, teamPairKey } from './nhlAbbr.ts'
import type { NhlPlayoffBracketResponse } from './nhlPlayoffApiTypes.ts'
import { buildOfficialResultsFromNhlBracket } from './syncNhlToPoolResults.ts'

/**
 * The first-round matchups in bracket order, or null until the NHL has set all
 * eight. NHL series A-D are the East and E-H the West; neighbours meet in round 2.
 */
export function matchupsFromNhl(nhl: NhlPlayoffBracketResponse): Matchups | null {
  const byLetter = new Map(
    nhl.series.filter((s) => s.playoffRound === 1).map((s) => [s.seriesLetter, s]),
  )
  const side = (letters: string) =>
    [...letters].flatMap((letter): [string, string][] => {
      const s = byLetter.get(letter)
      if (!s?.topSeedTeam?.abbrev || !s.bottomSeedTeam?.abbrev) return []
      return [[normalizePoolAbbr(s.topSeedTeam.abbrev), normalizePoolAbbr(s.bottomSeedTeam.abbrev)]]
    })
  const matchups = { left: side('EFGH'), right: side('ABCD') }
  return matchups.left.length === 4 && matchups.right.length === 4 ? matchups : null
}

export function newSeason(year: number, matchups: Matchups): SeasonFile {
  return { year, matchups, results: {}, seriesScores: {}, players: [] }
}

export function isSeasonOver(season: SeasonFile): boolean {
  return season.results.g15 != null
}

/** The season with the NHL's winners and series scores. A recorded winner is never removed. */
export function updateSeason(season: SeasonFile, nhl: NhlPlayoffBracketResponse): SeasonFile {
  const games = buildGames(season.matchups)
  const winners = Object.entries(buildOfficialResultsFromNhlBracket(nhl, games)).filter(
    (entry): entry is [string, string] => entry[1] != null,
  )
  const results = { ...Object.fromEntries(winners), ...season.results }

  const seriesScores = { ...season.seriesScores }
  for (const game of games) {
    const { top, bottom } = getSlotTeams(game, results)
    if (!top || !bottom) continue
    const series = nhl.series.find(
      (s) =>
        s.playoffRound === game.round + 1 &&
        s.topSeedTeam?.abbrev &&
        s.bottomSeedTeam?.abbrev &&
        teamPairKey(s.topSeedTeam.abbrev, s.bottomSeedTeam.abbrev) === teamPairKey(top.abbr, bottom.abbr),
    )
    if (!series) continue
    const sameOrder = normalizePoolAbbr(series.topSeedTeam.abbrev) === top.abbr
    seriesScores[game.id] = {
      topWins: sameOrder ? series.topSeedWins : series.bottomSeedWins,
      bottomWins: sameOrder ? series.bottomSeedWins : series.topSeedWins,
    }
  }
  return { ...season, results, seriesScores }
}
