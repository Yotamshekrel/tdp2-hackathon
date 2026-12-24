import { publicApi } from '../api/client'
import { usePolling } from '../api/usePolling'
import { useErrorText, useI18n } from '../i18n/I18n'

interface Props { value: number | null; onChange: (teamId: number) => void }

/** Keeps reloading, so a bad connection or a team added late does not block registration. */
export function TeamPicker({ value, onChange }: Props) {
  const { t } = useI18n()
  const errorText = useErrorText()
  const { data: teams, error } = usePolling(publicApi.teams)
  if (!teams) return <p role="status">{error ? errorText(error) : t.common.loading}</p>
  return (
    <fieldset className="stack-tight">
      <legend>{t.login.team}</legend>
      <p>{teams.length ? t.login.teamHint : t.login.noTeams}</p>
      <div className="team-options">
        {teams.map((team) => (
          <label key={team.id} className="choice">
            <input type="radio" name="team" checked={value === team.id} onChange={() => onChange(team.id)} />
            <strong dir="auto">{team.name}</strong>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
