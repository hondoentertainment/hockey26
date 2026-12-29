import { ALL_GAME_IDS } from '../config/bracket'
import { SEASONS } from '../config/seasons'

/** The finished 2026 season, as a realistic bracket for tests. */
export const SEASON_2026 = SEASONS.find((s) => s.year === 2026)!
export const GAMES = SEASON_2026.games
export const allGameIds = ALL_GAME_IDS
export const getGameById = (id: string) => GAMES.find((g) => g.id === id)
