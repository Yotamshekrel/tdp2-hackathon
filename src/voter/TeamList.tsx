import type { Team, VoterState } from '../api/types'
import { useI18n } from '../i18n/I18n'

export function TeamList({ state, onSelect }: { state: VoterState; onSelect: (teamId: number) => void }) {
  const { t } = useI18n()
  const { me, teams, ratings, currentTeamId } = state
  const isRated = (team: Team) => ratings.some((rating) => rating.teamId === team.id)
  const status = (team: Team) => {
    if (team.id === me.teamId) return t.voter.yourTeam
    if (!team.isOpen) return t.voter.notYet
    return isRated(team) ? t.voter.rated : t.voter.toRate
  }

  return (
    <>
      <h1 className="title">{t.voter.teams}</h1>
      {currentTeamId !== null && currentTeamId === me.teamId && <p className="lead">{t.voter.ownOnStage}</p>}
      <ol className="team-list">
        {teams.map((team) => {
          const canRate = team.isOpen && team.id !== me.teamId
          return (
            <li key={team.id} className={team.id === currentTeamId ? 'team-row is-current' : 'team-row'}>
              <div>
                {team.id === currentTeamId && <span className="label">{t.voter.onStage}</span>}
                <strong className="team-name" dir="auto">{team.name}</strong>
                <span className="team-status">{status(team)}</span>
              </div>
              {canRate && (
                <button type="button" className={isRated(team) ? 'button button-outline' : 'button button-blue'}
                  aria-label={`${isRated(team) ? t.voter.change : t.voter.rate}: ${team.name}`} onClick={() => onSelect(team.id)}>
                  {isRated(team) ? t.voter.change : t.voter.rate}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
