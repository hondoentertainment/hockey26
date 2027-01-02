import { POINTS_BY_ROUND } from '../config/bracket'
import type { BracketGame, Picks, RoundIndex } from '../config/bracketTypes'
import type { SeriesScore } from '../config/seasonFile'

export type WinProjectionRow = {
  id: string
  name: string
  /** Current points from decided series only. */
  total: number
  /** Competition rank by current points (1 = leader; ties share a rank). */
  rank: number
  /** Probability of finishing 1st across all remaining outcomes (0..1). */
  championPct: number
  /** Number of series with an official winner so far. */
  decidedPicks: number
  /** Decided series this entry called correctly. */
  correctPicks: number
  /** correctPicks / decidedPicks (0 when nothing is decided yet). */
  pickAccuracy: number
}

/** A series whose two teams are known but whose winner is not. */
export type OpenSeries = {
  gameId: string
  round: RoundIndex
  teams: [string, string]
  /** Each entry's chance to win the pool if the first or the second team wins. */
  chances: Record<string, [number, number]>
}

type PlayerInput = { id: string; name: string; picks: Picks }

const isDecided = (v: string | null | undefined): v is string => v != null && v !== ''

/** Chance that the first team wins a best of seven from this score, each game being 50/50. */
export function seriesChance({ topWins, bottomWins }: SeriesScore): number {
  if (topWins >= 4) return 1
  if (bottomWins >= 4) return 0
  return (
    (seriesChance({ topWins: topWins + 1, bottomWins }) +
      seriesChance({ topWins, bottomWins: bottomWins + 1 })) /
    2
  )
}

/** The teams in a series, or null until both are known. */
export function seriesTeams(game: BracketGame, results: Picks): [string, string] | null {
  if (game.kind === 'r1') return [game.top.abbr, game.bottom.abbr]
  const [a, b] = game.feeds.map((id) => results[id])
  return isDecided(a) && isDecided(b) ? [a, b] : null
}

/**
 * Plays out every way the remaining series can end, at most 2^15 of them. Each game is 50/50, so a
 * team that leads its series is likelier to win it. Entries tied for first share the win.
 */
export function projectPool(
  players: readonly PlayerInput[],
  results: Picks,
  games: readonly BracketGame[],
  seriesScores: Record<string, SeriesScore> = {},
): { rows: WinProjectionRow[]; open: OpenSeries[] } {
  const count = players.length
  const decided = games.filter((g) => isDecided(results[g.id]))
  const undecided = games.filter((g) => !isDecided(results[g.id]))
  const correct = players.map((p) => decided.filter((g) => p.picks[g.id] === results[g.id]))
  const totals = correct.map((list) => list.reduce((n, g) => n + POINTS_BY_ROUND[g.round], 0))

  const firsts = new Float64Array(count)
  const open = undecided.flatMap((game, index) => {
    const teams = seriesTeams(game, results)
    return teams ? [{ game, index, teams, firsts: [new Float64Array(count), new Float64Array(count)] as const }] : []
  })
  const topChance = undecided.map((g) => seriesChance(seriesScores[g.id] ?? { topWins: 0, bottomWins: 0 }))

  const state: Picks = { ...results }
  const scores = [...totals]
  const sides = undecided.map(() => 0)

  const play = (index: number, chance: number): void => {
    if (chance === 0) return
    if (index === undecided.length) {
      const best = Math.max(...scores)
      const leaders = scores.flatMap((s, i) => (s === best ? [i] : []))
      const credit = chance / leaders.length
      for (const i of leaders) {
        firsts[i]! += credit
        for (const o of open) o.firsts[sides[o.index] as 0 | 1][i]! += credit
      }
      return
    }
    // Games are listed in round order, so both teams are known by now.
    const game = undecided[index]!
    const teams = seriesTeams(game, state)!
    const points = POINTS_BY_ROUND[game.round]
    for (const side of [0, 1] as const) {
      state[game.id] = teams[side]
      sides[index] = side
      const right = players.map((p) => p.picks[game.id] === teams[side])
      right.forEach((r, i) => r && (scores[i]! += points))
      play(index + 1, chance * (side === 0 ? topChance[index]! : 1 - topChance[index]!))
      right.forEach((r, i) => r && (scores[i]! -= points))
    }
    state[game.id] = null
  }
  if (count > 0) play(0, 1)

  const rows = players.map(
    (p, i): WinProjectionRow => ({
      id: p.id,
      name: p.name,
      total: totals[i]!,
      rank: 1 + totals.filter((t) => t > totals[i]!).length,
      championPct: firsts[i]!,
      decidedPicks: decided.length,
      correctPicks: correct[i]!.length,
      pickAccuracy: decided.length > 0 ? correct[i]!.length / decided.length : 0,
    }),
  )
  rows.sort((a, b) => b.championPct - a.championPct || b.total - a.total || a.name.localeCompare(b.name))

  return {
    rows,
    open: open.map(({ game, index, teams, firsts: [top, bottom] }) => ({
      gameId: game.id,
      round: game.round,
      teams,
      chances: Object.fromEntries(
        players.map((p, i) => [
          p.id,
          [
            topChance[index]! > 0 ? top[i]! / topChance[index]! : 0,
            topChance[index]! < 1 ? bottom[i]! / (1 - topChance[index]!) : 0,
          ],
        ]),
      ),
    })),
  }
}

export type Cheer = {
  gameId: string
  round: RoundIndex
  /** The team to cheer for, and the one they play. */
  team: string
  opponent: string
  /** Chance to win the pool if that team wins, and if it loses. */
  ifWin: number
  ifLose: number
}

/** Who one entry should cheer for, the series that matters most first. */
export function cheeringGuide(open: readonly OpenSeries[], playerId: string): Cheer[] {
  return open
    .map(({ gameId, round, teams, chances }) => {
      const [top, bottom] = chances[playerId] ?? [0, 0]
      const side = top >= bottom ? 0 : 1
      return {
        gameId,
        round,
        team: teams[side],
        opponent: teams[1 - side]!,
        ifWin: Math.max(top, bottom),
        ifLose: Math.min(top, bottom),
      }
    })
    .sort((a, b) => b.ifWin - b.ifLose - (a.ifWin - a.ifLose))
}

/** The results as they stood before each round that has been played, and now. */
export function stages(results: Picks, games: readonly BracketGame[]): { round: number; results: Picks }[] {
  const decidedIn = (round: number) => games.some((g) => g.round === round && isDecided(results[g.id]))
  const past = [0, 1, 2, 3].filter(decidedIn).map((round) => ({
    round,
    results: Object.fromEntries(games.filter((g) => g.round < round).map((g) => [g.id, results[g.id] ?? null])),
  }))
  return [...past, { round: 4, results }]
}
