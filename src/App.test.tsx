/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { SEASON_2026 } from './test/season2026'

// The site opens on the newest season. Pin the finished one so that adding a season can't change these.
vi.mock('./config/seasons', async (original) => {
  const { SEASONS } = await original<typeof import('./config/seasons')>()
  return { SEASONS: SEASONS.filter((s) => s.year === 2026) }
})

// Navigation is hash-driven; jsdom dispatches `hashchange` asynchronously, so
// page transitions are awaited via findBy* rather than asserted synchronously.
describe('App navigation and Win % tab', () => {
  beforeEach(() => {
    window.location.hash = ''
    localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    window.location.hash = ''
  })

  it('shows a nav button for every page', () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: /page navigation/i })
    within(nav).getByRole('button', { name: /^results$/i })
    within(nav).getByRole('button', { name: /win %/i })
    within(nav).getByRole('button', { name: /^make picks$/i })
    within(nav).getByRole('button', { name: /^what if$/i })
  })

  it('opens the Win % tab and renders the projection table', async () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: /page navigation/i })
    fireEvent.click(within(nav).getByRole('button', { name: /win %/i }))

    await screen.findByRole('heading', { level: 1, name: /^win percentage$/i })
    expect(
      screen.getByRole('heading', { name: /^projected standings$/i }),
    ).toBeInTheDocument()

    const table = screen.getByRole('table')
    within(table).getByRole('columnheader', { name: /^rank$/i })
    within(table).getByRole('columnheader', { name: /^name$/i })
    within(table).getByRole('columnheader', { name: /^pts$/i })
    within(table).getByRole('columnheader', { name: /chance to win/i })
    within(table).getByRole('columnheader', { name: /accuracy/i })

    // Real pool data renders rows with a champion percentage.
    expect(within(table).getAllByText(/%/).length).toBeGreaterThan(0)
    within(table).getByText('Jay')
  })

  it('switches back to Results from the Win % tab', async () => {
    window.location.hash = '#win'
    render(<App />)
    expect(
      screen.getByRole('heading', { level: 1, name: /^win percentage$/i }),
    ).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: /page navigation/i })
    fireEvent.click(within(nav).getByRole('button', { name: /^results$/i }))

    await screen.findByRole('heading', { name: /stanley cup pool results/i })
  })

  it('shows who a person had to cheer for, round by round', async () => {
    const jay = SEASON_2026.players.find((p) => p.name === 'Jay')!
    window.location.hash = `#win/${jay.id}`
    render(<App />)
    screen.getByRole('heading', { name: /jay/i, level: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Before the Final' }))
    const guide = screen.getByRole('region', { name: 'Cheering guide for Jay' })
    within(guide).getByText(/had to cheer for/i)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(within(guide).getAllByText(/if they lose/).length).toBeGreaterThan(4)
  })

  it("opens a person's bracket from the standings", async () => {
    render(<App />)
    const jay = screen.getAllByRole('link', { name: 'Jay' })[0]!
    window.location.hash = jay.getAttribute('href')!
    await screen.findByRole('heading', { level: 1, name: /jay’s bracket/i })
    expect(screen.getAllByText(/\((right|wrong)\)/).length).toBeGreaterThan(0)
  })

  it('closes entries once the playoffs have started', () => {
    window.location.hash = '#entry'
    render(<App />)
    screen.getByText(/entries for 2026 are closed/i)
  })

  it('explains a damaged entry link', () => {
    window.location.hash = '#entry/2026.0101.Kim'
    render(<App />)
    expect(screen.getByRole('alert')).toHaveTextContent(/isn’t complete/i)
  })
})
