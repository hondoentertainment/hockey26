import { useCallback, useEffect, useMemo, useState } from 'react'
import { ALL_GAME_IDS, POINTS_BY_ROUND } from './config/bracket'
import type { Picks } from './config/bracketTypes'
import { SEASONS, type Season } from './config/seasons'
import { BracketBoard } from './components/BracketBoard'
import { EntryPage } from './components/EntryPage'
import {
  coerceOfficialResultsByFeeds,
  dependentGameIds,
} from './lib/bracketResolve'
import {
  loadNhlLastSyncAt,
  loadResults,
  loadScoreOverrides,
  saveNhlLastSyncAt,
  saveResults,
  saveScoreOverrides,
  type ScoreOverride,
  type ScoreOverrides,
} from './lib/persistence'
import { entryYear } from './lib/entryCode'
import { fetchNhlPlayoffBracket } from './lib/fetchNhlPlayoffBracket'
import { buildOfficialResultsFromNhlBracket } from './lib/syncNhlToPoolResults'
import { buildLeaderboard } from './lib/rankings'
import { buildSeriesCorrectAudit } from './lib/seriesCorrectAudit'
import { buildWinProjection } from './lib/winProjection'
import './App.css'

const RAW_PICK_COLUMNS = [
  ['1A', 'g1'],
  ['1B', 'g2'],
  ['1C', 'g3'],
  ['1D', 'g4'],
  ['1E', 'g5'],
  ['1F', 'g6'],
  ['1G', 'g7'],
  ['1H', 'g8'],
  ['2A', 'g9'],
  ['2B', 'g10'],
  ['2C', 'g11'],
  ['2D', 'g12'],
  ['3A', 'g13'],
  ['3B', 'g14'],
  ['4', 'g15'],
] as const
const ROUND_LABELS = ['R1', 'R2', 'R3', 'Final'] as const

type RoundIndex = 0 | 1 | 2 | 3
type ScoreField = 'total' | RoundIndex
type Page = 'public' | 'winpct' | 'entry' | 'player' | 'admin'
type Route = { page: Page; /** Entry code or player id. */ param: string }

function routeFromHash(): Route {
  const [page = '', ...rest] = window.location.hash.replace(/^#/, '').split('/')
  const param = rest.join('/')
  switch (page.toLowerCase()) {
    case 'admin':
      return { page: 'admin', param }
    case 'win':
    case 'winpct':
      return { page: 'winpct', param }
    case 'entry':
      return { page: 'entry', param }
    case 'player':
      return { page: 'player', param }
    default:
      return { page: 'public', param: '' }
  }
}

function formatNhlLastSyncAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function emptyPicksForIds(ids: readonly string[]): Picks {
  const p: Picks = {}
  for (const id of ids) p[id] = null
  return p
}

/**
 * This browser's saved results, with the shipped winners on top, so an old save
 * never hides a series that has since been decided.
 */
function mergeResults(saved: Picks, season: Season): Picks {
  const merged = { ...emptyPicksForIds(ALL_GAME_IDS), ...saved, ...season.results }
  return coerceOfficialResultsByFeeds(merged, season.games)
}

function applyScoreOverrides(
  rows: ReturnType<typeof buildLeaderboard>,
  overrides: ScoreOverrides,
): ReturnType<typeof buildLeaderboard> {
  const scored = rows.map((row) => {
    const override = overrides[row.id]
    const byRound = row.byRound.map((score, index) => {
      const round = index as RoundIndex
      return override?.byRound?.[round] ?? score
    }) as [number, number, number, number]
    const hasRoundOverride = [0, 1, 2, 3].some(
      (round) => override?.byRound?.[round as RoundIndex] != null,
    )
    const total =
      override?.total ??
      (hasRoundOverride
        ? byRound.reduce((sum, score) => sum + score, 0)
        : row.total)
    return { ...row, total, byRound }
  })

  return scored
    .map((row) => ({
      ...row,
      rank: 1 + scored.filter((other) => other.total > row.total).length,
    }))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total
      return a.name.localeCompare(b.name)
    })
}

function parseScoreInput(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return null
  return Math.max(0, Math.trunc(value))
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function formatChampionPct(value: number): string {
  if (value <= 0) return '0%'
  if (value < 0.005) return '<1%'
  return `${Math.round(value * 100)}%`
}

export default function App() {
  const [route, setRoute] = useState<Route>(routeFromHash)
  const [year, setYear] = useState(SEASONS[0]!.year)

  useEffect(() => {
    const onHashChange = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // A shared entry link opens in its own season.
  const linkedYear = route.page === 'entry' ? entryYear(route.param) : null
  const season =
    SEASONS.find((s) => s.year === (linkedYear ?? year)) ?? SEASONS[0]!

  // Keyed by season, so every page starts fresh when the season changes.
  return (
    <SeasonPages
      key={season.year}
      season={season}
      route={route}
      onYear={(next) => {
        setYear(next)
        if (route.param) window.location.hash = ''
      }}
    />
  )
}

function SeasonPages({
  season,
  route: { page, param },
  onYear,
}: {
  season: Season
  route: Route
  onYear: (year: number) => void
}) {
  const { year, games: GAMES, players: poolPlayers, seriesScores } = season
  const [results, setResults] = useState<Picks>(() =>
    mergeResults(loadResults(year), season),
  )
  const [nhlError, setNhlError] = useState<string | null>(null)
  const [nhlLastSyncAt, setNhlLastSyncAt] = useState<string | null>(() =>
    loadNhlLastSyncAt(year),
  )
  const [nhlBusy, setNhlBusy] = useState(false)
  const [scoreOverrides, setScoreOverrides] =
    useState<ScoreOverrides>(() => loadScoreOverrides(year))

  const calculatedRankings = useMemo(
    () => buildLeaderboard(poolPlayers, results, GAMES),
    [results, poolPlayers, GAMES],
  )

  const rankings = useMemo(
    () => applyScoreOverrides(calculatedRankings, scoreOverrides),
    [calculatedRankings, scoreOverrides],
  )

  const rankingsById = useMemo(
    () => new Map(rankings.map((row) => [row.id, row])),
    [rankings],
  )

  const calculatedRankingsById = useMemo(
    () => new Map(calculatedRankings.map((row) => [row.id, row])),
    [calculatedRankings],
  )

  const seriesCorrectAudit = useMemo(
    () => buildSeriesCorrectAudit(poolPlayers, results, GAMES),
    [results, poolPlayers, GAMES],
  )

  const winProjection = useMemo(
    () => buildWinProjection(poolPlayers, results, GAMES),
    [results, poolPlayers, GAMES],
  )

  const undecidedSeries = useMemo(
    () => ALL_GAME_IDS.filter((id) => (results[id] ?? null) == null).length,
    [results],
  )

  const hasOfficialResults = useMemo(
    () => ALL_GAME_IDS.some((id) => (results[id] ?? null) != null),
    [results],
  )

  const canUseDataActions = page === 'admin'

  useEffect(() => {
    saveResults(year, results)
  }, [year, results])

  useEffect(() => {
    saveScoreOverrides(year, scoreOverrides)
  }, [year, scoreOverrides])

  const onResults = useCallback((gameId: string, abbr: string) => {
    setResults((prev) => {
      const next: Picks = { ...prev, [gameId]: abbr }
      for (const d of dependentGameIds(GAMES, [gameId])) {
        next[d] = null
      }
      return next
    })
  }, [GAMES])

  const onScoreOverride = useCallback(
    (playerId: string, field: ScoreField, value: number | null) => {
      setScoreOverrides((prev) => {
        const next = { ...prev }
        const current: ScoreOverride = next[playerId]
          ? {
              ...next[playerId],
              byRound: next[playerId].byRound
                ? { ...next[playerId].byRound }
                : undefined,
            }
          : {}

        if (field === 'total') {
          if (value == null) {
            delete current.total
          } else {
            current.total = value
          }
        } else {
          const byRound = { ...(current.byRound ?? {}) }
          if (value == null) {
            delete byRound[field]
          } else {
            byRound[field] = value
          }
          current.byRound =
            Object.keys(byRound).length > 0 ? byRound : undefined
        }

        if (current.total == null && current.byRound == null) {
          delete next[playerId]
        } else {
          next[playerId] = current
        }
        return next
      })
    },
    [],
  )

  const goOfficial = useCallback(() => {
    window.requestAnimationFrame(() => {
      document
        .getElementById('region-official-results')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  const goStandings = useCallback(() => {
    document
      .getElementById('section-pool-standings')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const goPublic = useCallback(() => {
    window.location.hash = ''
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const goWinPct = useCallback(() => {
    window.location.hash = 'win'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const goEntry = useCallback(() => {
    window.location.hash = 'entry'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const goAdmin = useCallback(() => {
    window.location.hash = 'admin'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const nav = (
    <PageNav
      page={page}
      year={year}
      onYear={onYear}
      onPublic={goPublic}
      onWinPct={goWinPct}
      onEntry={goEntry}
      onAdmin={goAdmin}
    />
  )

  if (page === 'entry') {
    return (
      <div className="app">
        <header className="app__header">{nav}</header>
        <EntryPage key={param} season={season} code={param} />
      </div>
    )
  }

  const player =
    page === 'player' ? poolPlayers.find((p) => p.id === param) : undefined
  if (player) {
    const row = rankingsById.get(player.id)!
    return (
      <div className="app">
        <header className="app__header">
          {nav}
          <div className="app__titleRow">
            <div>
              <p className="app__eyebrow">{year} playoff pool</p>
              <h1>{player.name}’s bracket</h1>
            </div>
          </div>
          <p className="app__lede">
            {row.total} point{row.total === 1 ? '' : 's'}, rank {row.rank} of{' '}
            {poolPlayers.length}. Green picks were right and struck-out picks were
            wrong.
          </p>
        </header>
        <BracketBoard games={GAMES} state={player.picks} results={results} mode="picks" />
      </div>
    )
  }

  if (page === 'winpct') {
    return (
      <div className="app">
        <header className="app__header">
          {nav}
          <div className="app__titleRow">
            <div>
              <p className="app__eyebrow">{year} playoff pool</p>
              <h1>Win percentage</h1>
            </div>
          </div>
          <p className="app__lede">
            Projected chance to win the pool and pick accuracy for every entry
            in the pool. The chances change whenever a series is decided.
          </p>
        </header>
        <main>
          <WinPercentTable
            rows={winProjection}
            undecidedSeries={undecidedSeries}
          />
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app__header">
        {nav}
        <div className="app__titleRow">
          <div>
            <p className="app__eyebrow">{year} playoff pool</p>
            <h1>Stanley Cup pool results</h1>
          </div>
          {!hasOfficialResults ? (
            <div className="app__headerScoreCol">
              <div
                className="app__noOfficialBanner"
                role="status"
                aria-live="polite"
              >
                <p className="app__noOfficialBanner__text">
                  <strong>Standings need official results first.</strong> The pool
                  table stays at 0 until winners are set in Official results
                  (or synced from the NHL).
                </p>
                <div className="app__noOfficialBanner__actions">
                  <button
                    type="button"
                    className="app__textBtn app__textBtn--primary"
                    onClick={goOfficial}
                  >
                    Go to Official results
                  </button>
                  <button
                    type="button"
                    className="app__textBtn"
                    onClick={goStandings}
                  >
                    View pool standings
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <p className="app__lede">
          Each correct series is worth 1, 2, 4 or 8 points by round, counted once the
          series is decided. Choose a name in the{' '}
          <button
            type="button"
            className="app__inlistLink"
            onClick={goStandings}
          >
            pool standings
          </button>{' '}
          to see that bracket.
        </p>
        {canUseDataActions ? (
          <details className="app__meta">
            <summary>Where the data comes from</summary>
            <p className="app__sub">
              This season is <code className="app__code">src/config/seasons/{year}.json</code>.
              Changes made on this page stay in this browser. To publish them, run{' '}
              <code className="app__code">npm run stats:update</code> for results or{' '}
              <code className="app__code">npm run entries:add</code> for people’s entry
              links, then commit the file.
            </p>
          </details>
        ) : null}
        <div id="region-official-results" className="app__toolbar">
          <div className="app__mode">
            <span className="app__modeLabel">
              {canUseDataActions ? 'Try out results' : 'Official bracket'}
            </span>
          </div>
          {canUseDataActions ? (
            <div className="app__nhl" aria-live="polite">
              <button
                type="button"
                className="btn-primary"
                id="sync-nhl-button"
                disabled={nhlBusy}
                onClick={async () => {
                  if (
                    !confirm(
                      'Replace official results using completed series from the NHL (api-web.nhle.com)?',
                    )
                  ) {
                    return
                  }
                  setNhlBusy(true)
                  setNhlError(null)
                  try {
                    const data = await fetchNhlPlayoffBracket(year)
                    const next = buildOfficialResultsFromNhlBracket(data, GAMES)
                    setResults(next)
                    const at = new Date().toISOString()
                    saveNhlLastSyncAt(year, at)
                    setNhlLastSyncAt(at)
                  } catch (e) {
                    setNhlError(
                      e instanceof Error
                        ? e.message
                        : 'Could not load the NHL bracket.',
                    )
                  } finally {
                    setNhlBusy(false)
                  }
                }}
              >
                {nhlBusy
                  ? 'Loading...'
                  : `Sync ${year} from NHL`}
              </button>
            </div>
          ) : null}
        </div>
        <p className="app__modeHint">
          {canUseDataActions
            ? 'Try out results and scores here. Changes are saved in this browser only and nobody else sees them.'
            : 'Official results drive the pool standings below.'}
        </p>
        {nhlLastSyncAt ? (
          <p className="app__nhlTrust" role="status">
            NHL data loaded {formatNhlLastSyncAt(nhlLastSyncAt)}.
          </p>
        ) : null}
        {nhlError ? (
          <p className="app__nhlMsg app__nhlMsg--err" role="alert">
            {nhlError}
          </p>
        ) : null}
      </header>

      <BracketBoard
        games={GAMES}
        state={results}
        mode="results"
        interactive={canUseDataActions}
        seriesScores={seriesScores}
        onPick={onResults}
      />

      <section
        className={canUseDataActions ? 'standings standings--admin' : 'standings'}
        id="section-pool-standings"
        aria-label={canUseDataActions ? 'What-if standings' : 'Pool standings'}
      >
        <h2 className="standings__title standings__title--emph">
          {canUseDataActions ? 'What-if standings' : 'Pool standings'}
        </h2>
        <p className="standings__sub">
          {hasOfficialResults ? (
            <>
              {poolPlayers.length} entries, ranked on the official
              results above. Round columns only include points from
              matchups with a decided winner (in-progress series stay at 0 for
              that slot).
              {canUseDataActions
                ? ' Scores you type here replace the calculated ones.'
                : ''}
            </>
          ) : (
            <>
              {poolPlayers.length} pool entries. Totals here stay 0 until you
              set{' '}
              <button
                type="button"
                className="app__inlistLink"
                onClick={goOfficial}
              >
                Official results
              </button>
              {canUseDataActions
                ? ' or use Sync from NHL.'
                : '.'}
            </>
          )}
        </p>
        <p className="standings__hintMobile">
          {canUseDataActions
            ? 'All populated score columns are shown and scroll horizontally on small screens.'
            : 'Compact view: rank, name, and total. Rotate or widen the screen to see R1-Final.'}
        </p>
        <div
          className={
            canUseDataActions
              ? 'standings__tableWrap standings__tableWrap--full'
              : 'standings__tableWrap'
          }
        >
          <table className="standings__table">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Name</th>
                <th scope="col">Total</th>
                <th scope="col" className="standings__colR">
                  R1
                </th>
                <th scope="col" className="standings__colR">
                  R2
                </th>
                <th scope="col" className="standings__colR">
                  R3
                </th>
                <th scope="col" className="standings__colR">
                  Final
                </th>
              </tr>
            </thead>
            <tbody>
              {rankings.map((row) => (
                <tr key={row.id}>
                  <td className="standings__num">{row.rank}</td>
                  <td className="standings__name">
                    <a href={`#player/${row.id}`}>{row.name}</a>
                  </td>
                  {canUseDataActions ? (
                    <EditableScoreCell
                      value={row.total}
                      className="standings__num standings__num--total"
                      ariaLabel={`${row.name} total score`}
                      onChange={(value) =>
                        onScoreOverride(row.id, 'total', value)
                      }
                    />
                  ) : (
                    <StaticScoreCell
                      value={row.total}
                      className="standings__num standings__num--total"
                    />
                  )}
                  {canUseDataActions ? (
                    <EditableScoreCell
                      value={row.byRound[0]}
                      className="standings__num standings__colR"
                      ariaLabel={`${row.name} round 1 score`}
                      onChange={(value) => onScoreOverride(row.id, 0, value)}
                    />
                  ) : (
                    <StaticScoreCell
                      value={row.byRound[0]}
                      className="standings__num standings__colR"
                    />
                  )}
                  {canUseDataActions ? (
                    <EditableScoreCell
                      value={row.byRound[1]}
                      className="standings__num standings__colR"
                      ariaLabel={`${row.name} round 2 score`}
                      onChange={(value) => onScoreOverride(row.id, 1, value)}
                    />
                  ) : (
                    <StaticScoreCell
                      value={row.byRound[1]}
                      className="standings__num standings__colR"
                    />
                  )}
                  {canUseDataActions ? (
                    <EditableScoreCell
                      value={row.byRound[2]}
                      className="standings__num standings__colR"
                      ariaLabel={`${row.name} round 3 score`}
                      onChange={(value) => onScoreOverride(row.id, 2, value)}
                    />
                  ) : (
                    <StaticScoreCell
                      value={row.byRound[2]}
                      className="standings__num standings__colR"
                    />
                  )}
                  {canUseDataActions ? (
                    <EditableScoreCell
                      value={row.byRound[3]}
                      className="standings__num standings__colR"
                      ariaLabel={`${row.name} final score`}
                      onChange={(value) => onScoreOverride(row.id, 3, value)}
                    />
                  ) : (
                    <StaticScoreCell
                      value={row.byRound[3]}
                      className="standings__num standings__colR"
                    />
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {canUseDataActions ? (
        <section className="pick-points" aria-labelledby="pick-points-title">
          <h2
            className="standings__title standings__title--emph"
            id="pick-points-title"
          >
            Pick points alignment
          </h2>
          <p className="standings__sub">
            Each cell shows the pick, official winner, and raw points
            earned for that slot. Standings edits are shown separately as the
            adjusted total.
          </p>
          <div className="pick-points__tableWrap">
            <table className="pick-points__table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Raw total</th>
                  <th scope="col">Adjusted total</th>
                  {RAW_PICK_COLUMNS.map(([header, gameId]) => {
                    const game = GAMES.find((g) => g.id === gameId)
                    const points = game ? POINTS_BY_ROUND[game.round] : 0
                    return (
                      <th scope="col" key={gameId}>
                        {header}
                        <span className="pick-points__headMeta">
                          {gameId.toUpperCase()} · {points} pt
                          {points === 1 ? '' : 's'}
                        </span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {poolPlayers.map((player) => {
                  const calculated = calculatedRankingsById.get(player.id)
                  const adjusted = rankingsById.get(player.id)
                  return (
                    <tr key={player.id}>
                      <th scope="row" className="pick-points__name">
                        {player.name}
                      </th>
                      <td className="pick-points__num">
                        {calculated?.total ?? 0}
                      </td>
                      <td className="pick-points__num pick-points__num--total">
                        {adjusted?.total ?? calculated?.total ?? 0}
                      </td>
                      {RAW_PICK_COLUMNS.map(([header, gameId]) => {
                        const game = GAMES.find((g) => g.id === gameId)
                        const pick = player.picks[gameId] ?? null
                        const winner = (results[gameId] as string | null) ?? null
                        const points =
                          game && winner != null && pick === winner
                            ? POINTS_BY_ROUND[game.round]
                            : 0
                        const status =
                          winner == null
                            ? 'pending'
                            : pick === winner
                              ? 'correct'
                              : 'miss'
                        const statusLabel =
                          status === 'pending'
                            ? 'Pending'
                            : status === 'correct'
                              ? 'Correct'
                              : 'Miss'

                        return (
                          <td
                            className={`pick-points__cell pick-points__cell--${status}`}
                            key={header}
                          >
                            <span className="pick-points__pick">
                              {pick ?? '-'}
                            </span>
                            <span className="pick-points__meta">
                              Winner: {winner ?? 'TBD'}
                            </span>
                            <span className="pick-points__points">
                              {statusLabel} · +{points}
                            </span>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {canUseDataActions ? (
        <section className="series-audit" aria-labelledby="series-audit-title">
          <h2
            className="standings__title standings__title--emph"
            id="series-audit-title"
          >
            Correct series audit
          </h2>
          <p className="standings__sub">
            Counts use raw picks against official winners before
            any typed scores. Each bar shows how many entries correctly picked that
            decided series, plus the matching names.
          </p>
          {seriesCorrectAudit.length > 0 ? (
            <div className="series-audit__list" role="list">
              {seriesCorrectAudit.map((row) => (
                <article
                  className="series-audit__row"
                  key={row.gameId}
                  role="listitem"
                >
                  <div className="series-audit__label">
                    <span className="series-audit__game">
                      {ROUND_LABELS[row.round]} · {row.gameId.toUpperCase()}
                    </span>
                    <span className="series-audit__winner">
                      Winner: {row.winner}
                    </span>
                  </div>
                  <div
                    className="series-audit__barTrack"
                    aria-label={`${row.correctCount} of ${row.totalEntries} entries picked ${row.winner} for ${row.gameId.toUpperCase()}`}
                  >
                    <div
                      className="series-audit__bar"
                      style={{ width: formatPercent(row.correctPercent) }}
                    />
                    <span className="series-audit__count">
                      {row.correctCount}/{row.totalEntries}
                    </span>
                  </div>
                  <p className="series-audit__names">
                    {row.correctNames.length > 0
                      ? row.correctNames.join(', ')
                      : 'No correct picks.'}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="standings__note">
              Set at least one official series winner to populate this audit.
            </p>
          )}
        </section>
      ) : null}

      {canUseDataActions ? (
        <section
          className="raw-sheet"
          aria-labelledby="raw-hockey-tracking-title"
        >
          <h2
            className="standings__title standings__title--emph"
            id="raw-hockey-tracking-title"
          >
            All picks
          </h2>
          <p className="standings__sub">
            Every entry with its number, scores and picks, by bracket column.
          </p>
          <div className="raw-sheet__tableWrap">
            <table className="raw-sheet__table">
              <thead>
                <tr>
                  <th scope="col">Number</th>
                  <th scope="col">Name</th>
                  <th scope="col">Rank</th>
                  <th scope="col">Total</th>
                  <th scope="col">R1</th>
                  <th scope="col">R2</th>
                  <th scope="col">R3</th>
                  <th scope="col">Final</th>
                  {RAW_PICK_COLUMNS.map(([header]) => (
                    <th scope="col" key={header}>
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {poolPlayers.map((player) => {
                  const ranking = rankingsById.get(player.id)
                  return (
                    <tr key={player.id}>
                      <td className="raw-sheet__num">{player.id}</td>
                      <td className="raw-sheet__name">{player.name}</td>
                      <td className="raw-sheet__num">{ranking?.rank ?? ''}</td>
                      <td className="raw-sheet__num raw-sheet__num--total">
                        {ranking?.total ?? ''}
                      </td>
                      <td className="raw-sheet__num">{ranking?.byRound[0] ?? ''}</td>
                      <td className="raw-sheet__num">{ranking?.byRound[1] ?? ''}</td>
                      <td className="raw-sheet__num">{ranking?.byRound[2] ?? ''}</td>
                      <td className="raw-sheet__num">{ranking?.byRound[3] ?? ''}</td>
                      {RAW_PICK_COLUMNS.map(([header, gameId]) => (
                        <td className="raw-sheet__pick" key={header}>
                          {player.picks[gameId] ?? ''}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}

function PageNav({
  page,
  year,
  onYear,
  onPublic,
  onWinPct,
  onEntry,
  onAdmin,
}: {
  page: Page
  year: number
  onYear: (year: number) => void
  onPublic: () => void
  onWinPct: () => void
  onEntry: () => void
  onAdmin: () => void
}) {
  const link = (target: Page, label: string, onClick: () => void) => (
    <button
      type="button"
      className={page === target ? 'app__navLink app__navLink--active' : 'app__navLink'}
      onClick={onClick}
    >
      {label}
    </button>
  )
  return (
    <nav className="app__nav" aria-label="Page navigation">
      {link('public', 'Results', onPublic)}
      {link('winpct', 'Win %', onWinPct)}
      {link('entry', 'Make picks', onEntry)}
      {link('admin', 'What if', onAdmin)}
      {SEASONS.length > 1 ? (
        <label className="app__season">
          Season{' '}
          <select value={year} onChange={(e) => onYear(Number(e.currentTarget.value))}>
            {SEASONS.map((s) => (
              <option key={s.year}>{s.year}</option>
            ))}
          </select>
        </label>
      ) : null}
    </nav>
  )
}

function WinPercentTable({
  rows,
  undecidedSeries,
}: {
  rows: ReturnType<typeof buildWinProjection>
  undecidedSeries: number
}) {
  return (
    <section className="winpct" aria-label="Win percentage">
      <h2 className="standings__title standings__title--emph">
        Projected standings
      </h2>
      <p className="standings__sub">
        {undecidedSeries > 0 ? (
          <>
            <strong>Chance to win</strong> projects every one of the{' '}
            {undecidedSeries} undecided{' '}
            {undecidedSeries === 1 ? 'series' : 'series'} as a 50/50 coin flip,
            then counts the share of outcomes where each entry finishes first
            (ties split the credit). <strong>Accuracy</strong> is correct picks
            over series already decided. Based on official results — no team
            strength is assumed.
          </>
        ) : (
          <>
            All series are decided, so <strong>chance to win</strong> reflects
            the final standings. <strong>Accuracy</strong> is correct picks over
            all decided series.
          </>
        )}
      </p>
      <div className="standings__tableWrap">
        <table className="standings__table winpct__table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Name</th>
              <th scope="col">Pts</th>
              <th scope="col">Chance to win</th>
              <th scope="col">Accuracy</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="standings__num">{row.rank}</td>
                <td className="standings__name">{row.name}</td>
                <td className="standings__num standings__num--total">
                  {row.total}
                </td>
                <td className="standings__num">
                  <div className="winpct__chance">
                    <span
                      className="winpct__barTrack"
                      aria-hidden="true"
                    >
                      <span
                        className="winpct__bar"
                        style={{ width: formatPercent(row.championPct) }}
                      />
                    </span>
                    <span className="winpct__chanceVal">
                      {formatChampionPct(row.championPct)}
                    </span>
                  </div>
                </td>
                <td className="standings__num">
                  {row.decidedPicks > 0 ? (
                    <>
                      {formatPercent(row.pickAccuracy)}
                      <span className="winpct__accMeta">
                        {' '}
                        {row.correctPicks}/{row.decidedPicks}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function StaticScoreCell({
  value,
  className,
}: {
  value: number
  className: string
}) {
  return <td className={className}>{value}</td>
}

function EditableScoreCell({
  value,
  className,
  ariaLabel,
  onChange,
}: {
  value: number
  className: string
  ariaLabel: string
  onChange: (value: number | null) => void
}) {
  return (
    <td className={className}>
      <input
        className="standings__scoreInput"
        type="number"
        min="0"
        step="1"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onChange(parseScoreInput(event.currentTarget.value))}
      />
    </td>
  )
}
