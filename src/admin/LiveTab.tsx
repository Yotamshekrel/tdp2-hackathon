import { useState } from 'react'
import { useI18n } from '../i18n/I18n'
import { Dialog } from '../ui/Dialog'
import type { TabProps } from './AdminApp'
import { judgesMissing, progress } from './selectors'

export function LiveTab({ state, api, busy, act, openTab }: TabProps) {
  const { t } = useI18n()
  const text = t.admin.live
  const [isClosing, setIsClosing] = useState(false)
  const current = state.teams.find((team) => team.id === state.currentTeamId)
  const next = state.teams.find((team) => !team.isOpen)
  const openTeams = state.teams.filter((team) => team.isOpen)
  const missing = openTeams.map((team) => ({ team, judges: judgesMissing(state, team) })).filter((row) => row.judges.length > 0)

  const close = async () => {
    setIsClosing(false)
    if (await act(() => api.setVotingClosed(true))) openTab('results')
  }

  return (
    <>
      <section className="stage">
        <div>
          <p className="label">{state.votingClosed ? text.closed : text.onStage}</p>
          <h1 className="display" dir="auto">{current?.name ?? text.nobody}</h1>
          {current && <p className="lead">{text.ratings}: {progress(state, current).rated}/{progress(state, current).total}</p>}
        </div>
        <div className="stack-tight">
          {!state.votingClosed && (next
            ? <button type="button" className="button button-dark" disabled={busy} onClick={() => void act(() => api.present(next.id))}>{text.next(next.name)}</button>
            : state.teams.length > 0 && <p className="label">{text.allDone}</p>)}
          {state.votingClosed
            ? <button type="button" className="button button-line" disabled={busy} onClick={() => void act(() => api.setVotingClosed(false))}>{text.reopen}</button>
            : <button type="button" className="button button-line" disabled={busy} onClick={() => setIsClosing(true)}>{text.close}</button>}
        </div>
      </section>

      <div className="table-wrap">
        <table>
          <thead><tr><th>{t.admin.results.team}</th><th>{t.admin.people.status}</th><th>{text.ratings}</th><th>{text.missingJudges}</th><th /></tr></thead>
          <tbody>
            {state.teams.map((team) => {
              const { rated, total } = progress(state, team)
              const judges = judgesMissing(state, team)
              return (
                <tr key={team.id} className={team.id === state.currentTeamId ? 'is-current' : undefined}>
                  <th scope="row" dir="auto">{team.name}</th>
                  <td>{team.isOpen ? text.open : text.notOpen}</td>
                  <td>{rated}/{total}</td>
                  <td>{!team.isOpen ? '' : judges.length ? judges.map((judge) => judge.name).join(', ') : text.none}</td>
                  <td className="actions">
                    {!state.votingClosed && team.id !== state.currentTeamId &&
                      <button type="button" className="link" disabled={busy} onClick={() => void act(() => api.present(team.id))}>{text.present}</button>}
                    {!state.votingClosed && team.isOpen &&
                      <button type="button" className="link" disabled={busy} onClick={() => void act(() => api.hideTeam(team.id))}>{text.hide}</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {isClosing && (
        <Dialog title={text.closeTitle} onClose={() => setIsClosing(false)}>
          <p>{text.closeText}</p>
          {missing.length > 0 && (
            <div className="warning">
              <p><strong>{text.closeWarning}</strong></p>
              <ul>{missing.map(({ team, judges }) => <li key={team.id}><bdi>{team.name}</bdi>: {judges.map((judge) => judge.name).join(', ')}</li>)}</ul>
              <p>{text.closeWarningHint}</p>
            </div>
          )}
          {openTeams.length < state.teams.length && <p className="warning">{text.unopened(state.teams.length - openTeams.length)}</p>}
          <div className="dialog-actions">
            <button type="button" className="button button-line" onClick={() => setIsClosing(false)}>{t.common.cancel}</button>
            <button type="button" className="button button-dark" disabled={busy} onClick={() => void close()}>{text.close}</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
