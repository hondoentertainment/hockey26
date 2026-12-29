import type { BracketGame, Picks } from '../config/bracketTypes'
import type { SeriesScore } from '../config/seasonFile'
import { BracketGameCard } from './BracketGameCard'

type Props = {
  games: readonly BracketGame[]
  state: Picks
  mode: 'picks' | 'results'
  interactive?: boolean
  seriesScores?: Record<string, SeriesScore>
  /** Official winners, to mark picks right or wrong. */
  results?: Picks
  onPick?: (gameId: string, abbr: string) => void
}

/** The whole bracket: West on the left, East on the right, the Final between. */
export function BracketBoard({
  games,
  state,
  mode,
  interactive = false,
  seriesScores = {},
  results,
  onPick,
}: Props) {
  const cards = (side: BracketGame['side'], round: number) =>
    games
      .filter((g) => g.side === side && g.round === round)
      .map((g) => (
        <BracketGameCard
          key={g.id}
          game={g}
          state={state}
          mode={mode}
          layout="bracket"
          interactive={interactive}
          seriesScore={seriesScores[g.id] ?? null}
          results={results}
          onPick={onPick}
        />
      ))

  const conference = (side: 'left' | 'right') => (
    <div className={`bracket__col bracket__col--${side}`}>
      <div className="bracket__rounds">
        <div className="bracket__roundGroup">
          <h3 className="bracket__roundTitle">First round</h3>
          <div className="bracket__r1Grid">{cards(side, 0)}</div>
        </div>
        <div className="bracket__roundGroup">
          <h3 className="bracket__roundTitle">Second round</h3>
          <div className="bracket__r2Row">{cards(side, 1)}</div>
        </div>
        <div className="bracket__roundGroup">
          <h3 className="bracket__roundTitle">Conference finals</h3>
          {cards(side, 2)}
        </div>
      </div>
    </div>
  )

  return (
    <main className="bracket" id="bracket-main">
      <h2 className="bracket__confHeading bracket__confHeading--west">Western Conference</h2>
      <h2 className="bracket__confHeading bracket__confHeading--championship">Championship</h2>
      <h2 className="bracket__confHeading bracket__confHeading--east">Eastern Conference</h2>
      {conference('left')}
      <div className="bracket__col bracket__col--final">
        <h3 className="bracket__roundTitle bracket__roundTitle--center">Stanley Cup Final</h3>
        {cards('final', 3)}
      </div>
      {conference('right')}
    </main>
  )
}
