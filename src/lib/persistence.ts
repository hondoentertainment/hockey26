import type { Picks } from '../config/bracketTypes'

/** 2026 keeps the names it had before the site covered more than one season. */
const key = (year: number, name: string) =>
  year === 2026 ? `hockey26.${name}` : `hockey26.${year}.${name}`

const RESULTS = 'results'
const NHL_LAST_SYNC = 'nhlLastSyncAt'
const SCORE_OVERRIDES = 'scoreOverrides'

export type ScoreOverride = {
  total?: number
  byRound?: Partial<Record<0 | 1 | 2 | 3, number>>
}

export type ScoreOverrides = Record<string, ScoreOverride>

function readJson(k: string): Picks {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(k)
    if (!raw) return {}
    const p = JSON.parse(raw) as unknown
    if (p == null || typeof p !== 'object' || Array.isArray(p)) return {}
    return p as Picks
  } catch {
    return {}
  }
}

function writeJson(k: string, value: Picks): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(k, JSON.stringify(value))
  } catch {
    // ignore quota / private mode
  }
}

function loadScoreOverridesJson(year: number): ScoreOverrides {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(key(year, SCORE_OVERRIDES))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const out: ScoreOverrides = {}
    for (const [playerId, value] of Object.entries(parsed)) {
      if (value == null || typeof value !== 'object' || Array.isArray(value)) {
        continue
      }
      const source = value as {
        total?: unknown
        byRound?: unknown
      }
      const next: ScoreOverride = {}
      if (typeof source.total === 'number' && Number.isFinite(source.total)) {
        next.total = source.total
      }
      if (
        source.byRound != null &&
        typeof source.byRound === 'object' &&
        !Array.isArray(source.byRound)
      ) {
        const byRound: ScoreOverride['byRound'] = {}
        for (const round of [0, 1, 2, 3] as const) {
          const valueForRound = (source.byRound as Record<string, unknown>)[round]
          if (
            typeof valueForRound === 'number' &&
            Number.isFinite(valueForRound)
          ) {
            byRound[round] = valueForRound
          }
        }
        if (Object.keys(byRound).length > 0) next.byRound = byRound
      }
      if (next.total != null || next.byRound != null) out[playerId] = next
    }
    return out
  } catch {
    return {}
  }
}

function saveScoreOverridesJson(year: number, value: ScoreOverrides): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key(year, SCORE_OVERRIDES), JSON.stringify(value))
  } catch {
    // ignore quota / private mode
  }
}

export function loadResults(year: number): Picks {
  return readJson(key(year, RESULTS))
}

export function saveResults(year: number, results: Picks): void {
  writeJson(key(year, RESULTS), results)
}

export function loadScoreOverrides(year: number): ScoreOverrides {
  return loadScoreOverridesJson(year)
}

export function saveScoreOverrides(year: number, overrides: ScoreOverrides): void {
  saveScoreOverridesJson(year, overrides)
}

/** ISO timestamp string from the last successful NHL sync, or null. */
export function loadNhlLastSyncAt(year: number): string | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(key(year, NHL_LAST_SYNC))
    if (!raw) return null
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : raw
  } catch {
    return null
  }
}

export function saveNhlLastSyncAt(year: number, iso: string | null): void {
  if (typeof localStorage === 'undefined') return
  try {
    if (iso == null) {
      localStorage.removeItem(key(year, NHL_LAST_SYNC))
    } else {
      localStorage.setItem(key(year, NHL_LAST_SYNC), iso)
    }
  } catch {
    // ignore
  }
}
