import { useState } from 'react'
import { ALL_GAME_IDS } from '../config/bracket'
import type { Picks } from '../config/bracketTypes'
import type { Season } from '../config/seasons'
import { dependentGameIds } from '../lib/bracketResolve'
import { decodeEntry, encodeEntry, isComplete } from '../lib/entryCode'
import { BracketBoard } from './BracketBoard'

/** Fill in a bracket and share it as a link, or look at one someone shared. */
export function EntryPage({
  season,
  code,
}: {
  season: Season
  code: string
}) {
  const { year, games } = season
  const started = Object.values(season.seriesScores).some((s) => s.topWins + s.bottomWins > 0)
  const shared = code ? decodeEntry(code, games) : null
  const [picks, setPicks] = useState<Picks>({})
  const [name, setName] = useState('')
  const [copied, setCopied] = useState(false)

  if (shared && shared.year === year) {
    return (
      <>
        <h1>{shared.name}’s picks</h1>
        <p className="app__lede">
          {year} playoffs, {shared.picks.g15} to win the Stanley Cup.
        </p>
        <BracketBoard games={games} state={shared.picks} mode="picks" results={season.results} />
      </>
    )
  }

  const invalid = code ? (
    <p className="app__nhlMsg app__nhlMsg--err" role="alert">
      That entry link isn’t complete, or it is for a season this site doesn’t have. Ask for it again.
    </p>
  ) : null

  if (started) {
    return (
      <>
        {invalid}
        <h1>Make picks</h1>
        <p className="app__lede">
          Entries for {year} are closed. The {year + 1} bracket opens here in April, once the NHL
          has set the first round.
        </p>
      </>
    )
  }

  const picked = ALL_GAME_IDS.filter((id) => picks[id] != null).length
  const link =
    name.trim() && isComplete(picks, games)
      ? `${window.location.origin}${window.location.pathname}#entry/${encodeEntry({ year, name, picks }, games)}`
      : null

  const onPick = (gameId: string, abbr: string) => {
    setCopied(false)
    setPicks((prev) => {
      const old = prev[gameId]
      const next: Picks = { ...prev, [gameId]: abbr }
      // The team that was picked here before can't go on to win later rounds.
      for (const id of dependentGameIds(games, [gameId])) {
        if (old != null && old !== abbr && next[id] === old) next[id] = null
      }
      return next
    })
  }

  return (
    <>
      {invalid}
      <h1>Make your {year} picks</h1>
      <p className="app__lede">
        Choose a winner for every series, then send the link to whoever runs your pool. Nothing is
        saved until you do.
      </p>
      <div className="entry__form">
        <label>
          Your name
          <input
            value={name}
            maxLength={40}
            autoComplete="name"
            onChange={(e) => {
              setName(e.currentTarget.value)
              setCopied(false)
            }}
          />
        </label>
        <button
          type="button"
          className="btn-primary"
          disabled={!link}
          onClick={() => {
            if (!link) return
            // The link is also shown below, for browsers that refuse the clipboard.
            navigator.clipboard?.writeText(link).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }}
        >
          {copied ? 'Link copied' : 'Copy my entry link'}
        </button>
        <span role="status">
          {picked} of {ALL_GAME_IDS.length} picked
        </span>
      </div>
      {link ? <p className="entry__link">{link}</p> : null}
      <BracketBoard games={games} state={picks} mode="picks" interactive onPick={onPick} />
    </>
  )
}
