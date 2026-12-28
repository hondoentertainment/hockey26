/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { decodeEntry } from '../lib/entryCode'
import { SEASON_2026 } from '../test/season2026'
import { EntryPage } from './EntryPage'

const open = { ...SEASON_2026, year: 2027, results: {}, seriesScores: {}, players: [] }

afterEach(cleanup)

const pickAll = (team: 0 | 1) => {
  for (const card of document.querySelectorAll('[data-game]')) {
    fireEvent.click(card.querySelectorAll('button')[team]!)
  }
}

describe('EntryPage', () => {
  it('makes a link that holds the finished bracket', () => {
    render(<EntryPage season={open} code="" />)
    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: 'Kim' } })
    expect(screen.getByRole('button', { name: /copy my entry link/i })).toBeDisabled()

    // Cards are in screen order, so go round until every series has a pick.
    for (let i = 0; i < 4; i++) pickAll(0)
    screen.getByText('15 of 15 picked')
    const entry = decodeEntry(screen.getByText(/#entry\//).textContent!, open.games)
    expect(entry).toMatchObject({ year: 2027, name: 'Kim' })
    expect(entry!.picks.g15).toBe(open.matchups.left[0]![0])
  })

  it('clears a team from later rounds when its first series is changed', () => {
    render(<EntryPage season={open} code="" />)
    for (let i = 0; i < 4; i++) pickAll(0)
    fireEvent.click(document.querySelector('[data-game="g1"]')!.querySelectorAll('button')[1]!)
    screen.getByText('12 of 15 picked')
  })
})
