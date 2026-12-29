import { describe, expect, it } from 'vitest'
import { SEASON_2026 } from '../test/season2026'
import type { NhlPlayoffBracketResponse } from './nhlPlayoffApiTypes'
import { isSeasonOver, matchupsFromNhl, newSeason, updateSeason } from './updateSeason'

type Series = NhlPlayoffBracketResponse['series'][number]

const series = (
  letter: string,
  round: number,
  top: string,
  bottom: string,
  topWins = 0,
  bottomWins = 0,
) =>
  ({
    seriesLetter: letter,
    playoffRound: round,
    topSeedTeam: { id: top.charCodeAt(0) * 100 + top.charCodeAt(1), abbrev: top },
    bottomSeedTeam: { id: bottom.charCodeAt(0) * 100 + bottom.charCodeAt(1) + 5000, abbrev: bottom },
    topSeedWins: topWins,
    bottomSeedWins: bottomWins,
  }) as unknown as Series

const { left, right } = SEASON_2026.matchups
const firstRound = () => [
  ...right.map(([a, b], i) => series('ABCD'[i]!, 1, a, b)),
  ...left.map(([a, b], i) => series('EFGH'[i]!, 1, a, b)),
]
const bracket = (list: Series[]) => ({ series: list }) as NhlPlayoffBracketResponse

const win = (s: Series, topWins: number, bottomWins: number) =>
  ({
    ...s,
    topSeedWins: topWins,
    bottomSeedWins: bottomWins,
    winningTeamId: topWins === 4 ? s.topSeedTeam!.id : bottomWins === 4 ? s.bottomSeedTeam!.id : undefined,
  }) as Series

describe('matchupsFromNhl', () => {
  it('puts the West on the left and the East on the right, whatever order the NHL sends', () => {
    expect(matchupsFromNhl(bracket(firstRound().reverse()))).toEqual({ left, right })
  })

  it('waits until all eight series are set', () => {
    expect(matchupsFromNhl(bracket(firstRound().slice(1)))).toBeNull()
    expect(matchupsFromNhl(bracket([]))).toBeNull()
  })
})

describe('updateSeason', () => {
  const start = newSeason(2027, { left, right })

  it('records winners and series scores, and leaves undecided series out', () => {
    const list = firstRound()
    const i = list.findIndex((s) => s.seriesLetter === 'E')
    const j = list.findIndex((s) => s.seriesLetter === 'F')
    list[i] = win(list[i]!, 4, 2)
    list[j] = win(list[j]!, 1, 3)
    const next = updateSeason(start, bracket(list))
    expect(next.results).toEqual({ g1: left[0]![0] })
    expect(next.seriesScores.g1).toEqual({ topWins: 4, bottomWins: 2 })
    expect(next.seriesScores.g2).toEqual({ topWins: 1, bottomWins: 3 })
    expect(isSeasonOver(next)).toBe(false)
  })

  it('never removes a winner or changes the entries', () => {
    const next = updateSeason(SEASON_2026, bracket([]))
    expect(next.results).toEqual(SEASON_2026.results)
    expect(next.players).toBe(SEASON_2026.players)
    expect(isSeasonOver(next)).toBe(true)
  })
})
