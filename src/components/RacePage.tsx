import { useMemo, useState } from 'react'
import type { Picks } from '../config/bracketTypes'
import { nhlNameForAbbr } from '../config/nhlTeamNames'
import type { Season } from '../config/seasons'
import { cheeringGuide, projectPool, stages } from '../lib/winProjection'

const ROUND_NAMES = ['First round', 'Second round', 'Conference final', 'Stanley Cup Final'] as const
const STAGE_NAMES = ['Start', 'After round 1', 'After round 2', 'Before the Final', 'Now'] as const

function formatChance(value: number): string {
  if (value <= 1e-9) return '0%'
  if (value < 0.005) return '<1%'
  if (value > 0.995 && value < 1 - 1e-9) return '>99%'
  return `${Math.round(value * 100)}%`
}

/** Everyone's chance to win the pool, and who one person should cheer for. */
export function RacePage({ season, results, playerId }: { season: Season; results: Picks; playerId: string }) {
  const { games, players, seriesScores } = season
  const history = useMemo(
    () =>
      stages(results, games).map((stage) => ({
        ...stage,
        // Series scores are only known as they are now.
        ...projectPool(players, stage.results, games, stage.round === 4 ? seriesScores : {}),
      })),
    [results, games, players, seriesScores],
  )
  const [chosen, setChosen] = useState<number | null>(null)
  const finished = history.at(-1)!.open.length === 0
  const now = history.length - 1
  const index = Math.min(chosen ?? now, now)
  const { rows, open, round } = history[index]!
  const label = (i: number) => (i === now && finished ? 'Final result' : STAGE_NAMES[history[i]!.round]!)

  const person = players.find((p) => p.id === playerId)
  const guide = person ? cheeringGuide(open, person.id) : []
  const matters = guide.filter((c) => c.ifWin - c.ifLose >= 0.0005)
  const chance = rows.find((r) => r.id === person?.id)?.championPct ?? 0
  const choose = (id: string) => {
    window.location.hash = id ? `win/${id}` : 'win'
  }

  return (
    <>
      <div className="race__controls">
        <div className="segmented" role="group" aria-label="Point in the playoffs">
          {history.map((stage, i) => (
            <button
              key={stage.round}
              type="button"
              className={i === index ? 'segmented__btn is-active' : 'segmented__btn'}
              aria-pressed={i === index}
              onClick={() => setChosen(i)}
            >
              {label(i)}
            </button>
          ))}
        </div>
        <label className="app__season">
          Show{' '}
          <select value={person?.id ?? ''} onChange={(e) => choose(e.currentTarget.value)}>
            <option value="">Choose your name</option>
            {[...players]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
      </div>

      {person ? (
        <section className="winpct race__person" aria-label={`Cheering guide for ${person.name}`}>
          <h2 className="standings__title standings__title--emph">
            {open.length === 0
              ? chance > 0
                ? `${person.name} won the pool${chance < 1 ? ', tied for first' : ''}`
                : `${person.name}’s chances through the playoffs`
              : `Who ${person.name} ${round === 4 ? 'should cheer' : 'had to cheer'} for`}
          </h2>
          <ol className="race__path" aria-label="Chance to win the pool over time">
            {history.map((stage, i) => {
              const value = stage.rows.find((r) => r.id === person.id)!.championPct
              return (
                <li key={stage.round} className={i === index ? 'is-active' : undefined}>
                  <span className="race__column" aria-hidden="true">
                    <span style={{ height: `${value * 100}%` }} />
                  </span>
                  <strong>{formatChance(value)}</strong>
                  <span>{label(i)}</span>
                </li>
              )
            })}
          </ol>
          {open.length > 0 && matters.length === 0 ? (
            <p className="standings__note">
              {chance === 0
                ? `Nothing left can put ${person.name} in first.`
                : 'The series being played make no difference to this entry.'}
            </p>
          ) : null}
          {matters.length > 0 ? (
            <ul className="race__guide">
              {matters.map((c) => {
                const winner = results[c.gameId]
                return (
                  <li key={c.gameId}>
                    <span className="race__team">
                      <strong>{nhlNameForAbbr(c.team)}</strong> over {nhlNameForAbbr(c.opponent)}
                      <small>
                        {ROUND_NAMES[c.round]}
                        {winner ? `. ${nhlNameForAbbr(winner)} won.` : ''}
                      </small>
                    </span>
                    <span className="race__swing">
                      <strong>{formatChance(c.ifWin)}</strong> if they win
                      <small>{formatChance(c.ifLose)} if they lose</small>
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </section>
      ) : (
        <p className="standings__note race__prompt">
          Choose your name to see {finished ? 'who you had' : 'who'} to cheer for, and how much each series{' '}
          {finished ? 'mattered' : 'matters'} to you.
        </p>
      )}

      <section className="winpct" aria-label="Win percentage">
        <h2 className="standings__title standings__title--emph">Projected standings</h2>
        <p className="standings__sub">
          {open.length > 0 ? (
            <>
              <strong>Chance to win</strong> plays out every way the remaining series can end, with each game 50/50
              {round === 4 ? ' from the series scores so far' : ''}. Entries tied for first share the win.{' '}
            </>
          ) : (
            'Every series is decided. '
          )}
          <strong>Accuracy</strong> is correct picks over the series decided by then.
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
                <tr key={row.id} className={row.id === person?.id ? 'race__mine' : undefined}>
                  <td className="standings__num">{row.rank}</td>
                  <td className="standings__name">
                    <a href={`#win/${row.id}`}>{row.name}</a>
                  </td>
                  <td className="standings__num standings__num--total">{row.total}</td>
                  <td className="standings__num">
                    <div className="winpct__chance">
                      <span className="winpct__barTrack" aria-hidden="true">
                        <span className="winpct__bar" style={{ width: `${row.championPct * 100}%` }} />
                      </span>
                      <span className="winpct__chanceVal">{formatChance(row.championPct)}</span>
                    </div>
                  </td>
                  <td className="standings__num">
                    {row.decidedPicks > 0 ? (
                      <>
                        {Math.round(row.pickAccuracy * 100)}%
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
    </>
  )
}
