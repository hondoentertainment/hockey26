import { describe, expect, it } from 'vitest'
import { FINAL_ID, MAX_SCORE } from './bracket'
import { GAMES, allGameIds, getGameById } from '../test/season2026'

describe('bracket config invariants', () => {
  it('has 15 games and unique ids', () => {
    expect(GAMES).toHaveLength(15)
    const ids = GAMES.map((g) => g.id)
    expect(new Set(ids).size).toBe(15)
  })

  it('allGameIds matches GAMES', () => {
    expect(allGameIds.length).toBe(15)
    expect([...allGameIds].sort()).toEqual([...GAMES.map((g) => g.id)].sort())
  })

  it('round counts: 8+4+2+1', () => {
    const r0 = GAMES.filter((g) => g.round === 0).length
    const r1 = GAMES.filter((g) => g.round === 1).length
    const r2 = GAMES.filter((g) => g.round === 2).length
    const r3 = GAMES.filter((g) => g.round === 3).length
    expect(r0).toBe(8)
    expect(r1).toBe(4)
    expect(r2).toBe(2)
    expect(r3).toBe(1)
  })

  it('final is g15', () => {
    expect(FINAL_ID).toBe('g15')
    expect(getGameById('g15')?.round).toBe(3)
  })

  it('MAX_SCORE is 32', () => {
    expect(MAX_SCORE).toBe(32)
  })
})
