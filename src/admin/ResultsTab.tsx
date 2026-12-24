import { CRITERIA } from '../api/types'
import { useI18n } from '../i18n/I18n'
import type { TabProps } from './AdminApp'
import { downloadResults } from './exportCsv'
import { teamName } from './selectors'

const PODIUM_PLACES = 3
const MAX_SCORE = 100

export function ResultsTab({ state, api, busy, act }: TabProps) {
  const { t } = useI18n()
  const text = t.admin.results
  const needsDecision = (row: { tied: boolean; rank: number }) => state.votingClosed && row.tied && row.rank <= PODIUM_PLACES
  const users = new Map(state.users.map((user) => [user.attuid, user]))

  return (
    <>
      <div className="section-head">
        <p className="lead">{state.votingClosed ? text.final : text.live}</p>
        <button type="button" className="button button-line" onClick={() => downloadResults(state, t)}>{text.export}</button>
      </div>
      {state.results.some(needsDecision) && <p className="warning">{text.tieHint}</p>}

      <div className="table-wrap">
        <table className="results">
          <thead>
            <tr><th>{text.place}</th><th>{text.team}</th><th>{text.score}</th><th>{text.judges}</th><th>{text.crowd}</th></tr>
          </thead>
          <tbody>
            {state.results.map((row) => (
              <tr key={row.teamId}>
                <td className="rank">{row.score === null ? '–' : row.rank}</td>
                <th scope="row">
                  <span dir="auto">{teamName(state, row.teamId)}</span>
                  {row.tied && <span className="count">{text.tie}</span>}
                  {needsDecision(row) && (
                    <button type="button" className="link" disabled={busy} onClick={() => void act(() => api.breakTie(row.teamId))}>{text.winsTie}</button>
                  )}
                </th>
                <td className="score-cell">
                  <strong>{row.score?.toFixed(2) ?? '–'}</strong>
                  <span className="meter" aria-hidden="true"><i style={{ inlineSize: `${((row.score ?? 0) / MAX_SCORE) * 100}%` }} /></span>
                </td>
                <td>{row.judgeAverage?.toFixed(2) ?? '–'} <small>({text.votes(row.judgeVotes)})</small></td>
                <td>{row.crowdAverage?.toFixed(2) ?? '–'} <small>({text.votes(row.crowdVotes)})</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="subtitle">{text.details}</h2>
      {state.results.map(({ teamId }) => {
        const ratings = state.ratings.filter((rating) => rating.teamId === teamId)
        return (
          <details key={teamId}>
            <summary><bdi>{teamName(state, teamId)}</bdi> ({ratings.length})</summary>
            {ratings.length === 0 ? <p>{text.noRatings}</p> : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>{t.admin.people.name}</th><th>{t.admin.people.role}</th>
                      {CRITERIA.map((criterion) => <th key={criterion}>{t.criteria[criterion].name}</th>)}<th>{text.average}</th></tr>
                  </thead>
                  <tbody>
                    {ratings.map((rating) => {
                      const user = users.get(rating.attuid)
                      const average = CRITERIA.reduce((sum, criterion) => sum + rating[criterion], 0) / CRITERIA.length
                      return (
                        <tr key={rating.attuid} className={user?.status === 'blocked' ? 'is-blocked' : undefined}>
                          <th scope="row" dir="auto">{user?.name ?? rating.attuid}</th>
                          <td>{user && t.roles[user.role]}{user?.status === 'blocked' && ` (${t.admin.people.blocked})`}</td>
                          {CRITERIA.map((criterion) => <td key={criterion}>{rating[criterion]}</td>)}
                          <td>{average.toFixed(1)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        )
      })}
    </>
  )
}
