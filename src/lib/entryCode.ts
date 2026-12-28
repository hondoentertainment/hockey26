import type { BracketGame, Picks } from '../config/bracketTypes.ts'
import { getSlotTeams } from './bracketResolve.ts'

/**
 * One person's bracket packed into a link, so a pool needs no accounts or
 * database: `2027.0101…1.Natalie%20B`. Each digit is a series in order, 0 when
 * the first team shown wins and 1 when the second does.
 */
export type Entry = { year: number; name: string; picks: Picks }

const MAX_NAME_LENGTH = 40

export function isComplete(picks: Picks, games: readonly BracketGame[]): boolean {
  return games.every((g) => {
    const { top, bottom } = getSlotTeams(g, picks)
    const pick = picks[g.id]
    return pick != null && (pick === top?.abbr || pick === bottom?.abbr)
  })
}

export function encodeEntry({ year, name, picks }: Entry, games: readonly BracketGame[]): string {
  if (!isComplete(picks, games)) throw new Error('Pick a winner for every series first.')
  const digits = games.map((g) => (picks[g.id] === getSlotTeams(g, picks).top?.abbr ? '0' : '1'))
  return `${year}.${digits.join('')}.${encodeURIComponent(name.trim())}`
}

/** The season a code or link belongs to, or null if it isn't one. */
export function entryYear(text: string): number | null {
  const m = text.match(/(\d{4})\.[01]{15}\./)
  return m ? Number(m[1]) : null
}

/** Reads a code, or a whole link that ends in one. Returns null when it isn't valid. */
export function decodeEntry(text: string, games: readonly BracketGame[]): Entry | null {
  const m = text.trim().match(/(\d{4})\.([01]{15})\.([^\s/?#]+)$/)
  if (!m) return null
  let name: string
  try {
    name = decodeURIComponent(m[3]!).trim()
  } catch {
    return null
  }
  if (!name || name.length > MAX_NAME_LENGTH) return null
  const picks: Picks = {}
  games.forEach((g, i) => {
    const { top, bottom } = getSlotTeams(g, picks)
    picks[g.id] = (m[2]![i] === '0' ? top : bottom)?.abbr ?? null
  })
  return { year: Number(m[1]), name, picks }
}

/** Add an entry to the pool, replacing an earlier one with the same name. */
export function addEntry<P extends { id: string; name: string; picks: Picks }>(
  players: readonly P[],
  entry: Entry,
): { id: string; name: string; picks: Picks }[] {
  const same = (name: string) => name.trim().toLowerCase() === entry.name.toLowerCase()
  if (players.some((p) => same(p.name))) {
    return players.map((p) => (same(p.name) ? { ...p, picks: entry.picks } : p))
  }
  const id = String(Math.max(0, ...players.map((p) => Number(p.id) || 0)) + 1)
  return [...players, { id, name: entry.name, picks: entry.picks }]
}
