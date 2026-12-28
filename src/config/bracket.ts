/**
 * The shape of a Stanley Cup bracket: 15 series, the same every year. Only the
 * first-round matchups change, and they come from `seasons/<year>.json`.
 */

import type { BracketGame, KnockoutGame } from './bracketTypes.ts'
import { t } from './nhlTeamNames.ts'

/** Four Western series (left) and four Eastern series (right), in bracket order. */
export type Matchups = {
  left: [string, string][]
  right: [string, string][]
}

export const POINTS_BY_ROUND = [1, 2, 4, 8] as const

const ko = (
  id: string,
  side: KnockoutGame['side'],
  indexInRound: number,
  round: KnockoutGame['round'],
  feeds: [string, string],
): KnockoutGame => ({ kind: 'ko', id, side, indexInRound, round, feeds })

const KNOCKOUT_GAMES: readonly KnockoutGame[] = [
  ko('g9', 'left', 0, 1, ['g1', 'g2']),
  ko('g10', 'left', 1, 1, ['g3', 'g4']),
  ko('g11', 'right', 0, 1, ['g5', 'g6']),
  ko('g12', 'right', 1, 1, ['g7', 'g8']),
  ko('g13', 'left', 0, 2, ['g9', 'g10']),
  ko('g14', 'right', 0, 2, ['g11', 'g12']),
  ko('g15', 'final', 0, 3, ['g13', 'g14']),
]

export function buildGames({ left, right }: Matchups): BracketGame[] {
  const firstRound = [...left, ...right].map(([top, bottom], i): BracketGame => ({
    kind: 'r1',
    id: `g${i + 1}`,
    side: i < 4 ? 'left' : 'right',
    indexInRound: i % 4,
    round: 0,
    top: t(top),
    bottom: t(bottom),
  }))
  return [...firstRound, ...KNOCKOUT_GAMES]
}

export const ALL_GAME_IDS: readonly string[] = Array.from({ length: 15 }, (_, i) => `g${i + 1}`)
export const FINAL_ID = 'g15'

/** 8×1 + 4×2 + 2×4 + 1×8. */
export const MAX_SCORE = 32
