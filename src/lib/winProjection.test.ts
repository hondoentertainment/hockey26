import { describe, expect, it } from 'vitest'
import { cheeringGuide, projectPool, seriesChance, stages } from './winProjection'
import type { BracketGame, Picks, Team } from '../config/bracketTypes'
import { GAMES, SEASON_2026 } from '../test/season2026'

const buildWinProjection = (...args: Parameters<typeof projectPool>) => projectPool(...args).rows

const team = (abbr: string): Team => ({ abbr, name: abbr })

const r1 = (id: string, top: string, bottom: string): BracketGame => ({
  kind: 'r1',
  id,
  side: 'left',
  indexInRound: 0,
  round: 0,
  top: team(top),
  bottom: team(bottom),
})

const ko = (
  id: string,
  feeds: [string, string],
  round: 1 | 2 | 3,
): BracketGame => ({
  kind: 'ko',
  id,
  side: 'left',
  indexInRound: 0,
  round,
  feeds,
})

describe('buildWinProjection', () => {
  it('splits champion odds 50/50 for a single undecided series', () => {
    const games = [r1('g1', 'X', 'Y')]
    const rows = buildWinProjection(
      [
        { id: 'a', name: 'A', picks: { g1: 'X' } },
        { id: 'b', name: 'B', picks: { g1: 'Y' } },
      ],
      {},
      games,
    )
    const a = rows.find((r) => r.id === 'a')!
    const b = rows.find((r) => r.id === 'b')!
    expect(a.championPct).toBeCloseTo(0.5)
    expect(b.championPct).toBeCloseTo(0.5)
    expect(a.decidedPicks).toBe(0)
    expect(a.pickAccuracy).toBe(0)
  })

  it('reports 100% champion and full accuracy when everything is decided', () => {
    const games = [r1('g1', 'X', 'Y')]
    const rows = buildWinProjection(
      [
        { id: 'a', name: 'A', picks: { g1: 'X' } },
        { id: 'b', name: 'B', picks: { g1: 'Y' } },
      ],
      { g1: 'X' },
      games,
    )
    const a = rows.find((r) => r.id === 'a')!
    const b = rows.find((r) => r.id === 'b')!
    expect(a.championPct).toBeCloseTo(1)
    expect(a.rank).toBe(1)
    expect(a.total).toBe(1)
    expect(a.correctPicks).toBe(1)
    expect(a.pickAccuracy).toBeCloseTo(1)
    expect(b.championPct).toBeCloseTo(0)
    expect(b.correctPicks).toBe(0)
    expect(b.pickAccuracy).toBe(0)
  })

  it('resolves knockout slots from feeder winners across scenarios', () => {
    // g1: X|Y, g2: Z|W decided to Z, final g3 feeds [g1, g2].
    // Final round worth more, so the champion pick dominates. With g1 open and
    // g2 settled on Z, the four leaves are (g1∈{X,Y}) × (g3∈{g1winner, Z}).
    const games = [
      r1('g1', 'X', 'Y'),
      r1('g2', 'Z', 'W'),
      ko('g3', ['g1', 'g2'], 1),
    ]
    const rows = buildWinProjection(
      [
        { id: 'a', name: 'A', picks: { g3: 'Z' } },
        { id: 'b', name: 'B', picks: { g3: 'X' } },
      ],
      { g2: 'Z' },
      games,
    )
    // A wins whenever Z takes the final; B only when X reaches and wins it.
    const a = rows.find((r) => r.id === 'a')!
    const b = rows.find((r) => r.id === 'b')!
    expect(a.championPct + b.championPct).toBeCloseTo(1)
    expect(a.championPct).toBeGreaterThan(b.championPct)
  })

  it('counts pick accuracy over decided series only', () => {
    const games = [r1('g1', 'X', 'Y'), r1('g2', 'Z', 'W')]
    const rows = buildWinProjection(
      [{ id: 'a', name: 'A', picks: { g1: 'X', g2: 'W' } }],
      { g1: 'X', g2: 'Z' },
      games,
    )
    const a = rows.find((r) => r.id === 'a')!
    expect(a.decidedPicks).toBe(2)
    expect(a.correctPicks).toBe(1)
    expect(a.pickAccuracy).toBeCloseTo(0.5)
  })

  it('champion percentages sum to 1 across all entries', () => {
    const games = [
      r1('g1', 'X', 'Y'),
      r1('g2', 'Z', 'W'),
      ko('g3', ['g1', 'g2'], 1),
    ]
    const rows = buildWinProjection(
      [
        { id: 'a', name: 'A', picks: { g1: 'X', g3: 'X' } },
        { id: 'b', name: 'B', picks: { g2: 'Z', g3: 'Z' } },
        { id: 'c', name: 'C', picks: { g1: 'Y', g3: 'W' } },
      ],
      {},
      games,
    )
    const sum = rows.reduce((s, r) => s + r.championPct, 0)
    expect(sum).toBeCloseTo(1)
  })
})

describe('series scores', () => {
  it('gives the team in front a better chance', () => {
    expect(seriesChance({ topWins: 0, bottomWins: 0 })).toBe(0.5)
    expect(seriesChance({ topWins: 3, bottomWins: 0 })).toBe(0.9375)
    expect(seriesChance({ topWins: 2, bottomWins: 3 })).toBe(0.25)
    expect(seriesChance({ topWins: 1, bottomWins: 4 })).toBe(0)
  })

  it('carry through to the chance to win the pool', () => {
    const rows = buildWinProjection(
      [
        { id: 'a', name: 'A', picks: { g1: 'X' } },
        { id: 'b', name: 'B', picks: { g1: 'Y' } },
      ],
      {},
      [r1('g1', 'X', 'Y')],
      { g1: { topWins: 3, bottomWins: 0 } },
    )
    expect(rows.map((r) => r.championPct)).toEqual([0.9375, 0.0625])
  })
})

describe('cheeringGuide', () => {
  const games = [r1('g1', 'X', 'Y'), r1('g2', 'Z', 'W'), ko('g3', ['g1', 'g2'], 1)]
  const players = [
    { id: 'a', name: 'A', picks: { g1: 'X', g2: 'Z', g3: 'X' } },
    { id: 'b', name: 'B', picks: { g1: 'Y', g2: 'Z', g3: 'Y' } },
  ]

  it('names the team to cheer for, the biggest swing first', () => {
    const guide = cheeringGuide(projectPool(players, {}, games).open, 'a')
    expect(guide.map((c) => [c.gameId, c.team, c.opponent])).toEqual([
      ['g1', 'X', 'Y'],
      ['g2', 'Z', 'W'],
    ])
    expect(guide[0]).toMatchObject({ ifWin: 1, ifLose: 0 })
    // Both picked Z, so that series changes nothing between them.
    expect(guide[1]!.ifWin - guide[1]!.ifLose).toBeCloseTo(0)
  })

  it('leaves out a series until both teams are known', () => {
    const ids = (results: Picks) => projectPool(players, results, games).open.map((o) => o.gameId)
    expect(ids({ g1: 'X' })).toEqual(['g2'])
    expect(ids({ g1: 'X', g2: 'Z' })).toEqual(['g3'])
    expect(ids({ g1: 'X', g2: 'Z', g3: 'Z' })).toEqual([])
  })

  it('agrees with the overall chance on the real 2026 pool', () => {
    for (const { results, round } of stages(SEASON_2026.results, GAMES)) {
      const { rows, open } = projectPool(SEASON_2026.players, results, GAMES)
      expect(rows.reduce((s, r) => s + r.championPct, 0)).toBeCloseTo(1)
      expect(open).toHaveLength([8, 4, 2, 1, 0][round]!)
      for (const row of rows)
        for (const o of open) {
          const [top, bottom] = o.chances[row.id]!
          expect((top + bottom) / 2).toBeCloseTo(row.championPct)
        }
    }
  })
})

describe('stages', () => {
  it('goes back to the start of each round that has begun', () => {
    expect(stages({}, GAMES).map((s) => s.round)).toEqual([4])
    const afterTwo = stages({ ...SEASON_2026.results, g13: null, g14: null, g15: null }, GAMES)
    expect(afterTwo.map((s) => s.round)).toEqual([0, 1, 4])
    expect(Object.keys(afterTwo[1]!.results)).toHaveLength(8)
  })
})
