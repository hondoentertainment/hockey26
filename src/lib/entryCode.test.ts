import { describe, expect, it } from 'vitest'
import { GAMES, SEASON_2026 } from '../test/season2026'
import { addEntry, decodeEntry, encodeEntry, entryYear } from './entryCode'

const picks = SEASON_2026.players[0]!.picks
const entry = { year: 2026, name: 'Zoë O’Neil. Jr', picks }

describe('entry links', () => {
  it('bring back every shipped bracket exactly', () => {
    for (const p of SEASON_2026.players) {
      const link = `https://example.com/#entry/${encodeEntry({ year: 2026, name: p.name, picks: p.picks }, GAMES)}`
      expect(decodeEntry(link, GAMES)).toEqual({ year: 2026, name: p.name.trim(), picks: p.picks })
    }
  })

  it('keep unusual names', () => {
    const code = encodeEntry(entry, GAMES)
    expect(decodeEntry(code, GAMES)?.name).toBe(entry.name)
    expect(entryYear(code)).toBe(2026)
  })

  it('refuse an unfinished bracket', () => {
    expect(() => encodeEntry({ ...entry, picks: { ...picks, g15: null } }, GAMES)).toThrow()
  })

  it.each(['', 'hello', '2026.0101.Kim', '2026.000000000000000.', '2026.000000000000000.%E0%A4%A', `2026.000000000000000.${'x'.repeat(41)}`])(
    'refuse %j',
    (text) => expect(decodeEntry(text, GAMES)).toBeNull(),
  )
})

describe('addEntry', () => {
  it('adds a new person and replaces a repeat name', () => {
    const one = addEntry([], { ...entry, name: 'Sam' })
    const two = addEntry(one, { ...entry, name: 'Alex' })
    expect(two.map((p) => p.id)).toEqual(['1', '2'])
    const again = addEntry(two, { ...entry, name: 'sam', picks: { ...picks, g1: 'X' } })
    expect(again).toHaveLength(2)
    expect(again[0]).toMatchObject({ id: '1', name: 'Sam', picks: { g1: 'X' } })
  })
})
