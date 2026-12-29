import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadResults, saveResults } from './persistence'

function mockStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
  }
}

describe('persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps each season apart', () => {
    const ls = mockStorage()
    vi.stubGlobal('localStorage', ls)
    saveResults(2026, { g1: 'COL', g2: 'DAL' })
    expect(loadResults(2026)).toEqual({ g1: 'COL', g2: 'DAL' })
    expect(loadResults(2027)).toEqual({})
  })

  it('returns {} for invalid JSON', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => '{ not json',
      setItem: () => {},
      removeItem: () => {},
    })
    expect(loadResults(2026)).toEqual({})
  })

  it('returns {} for array JSON', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => '[]',
      setItem: () => {},
      removeItem: () => {},
    })
    expect(loadResults(2026)).toEqual({})
  })
})
