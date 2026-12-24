import { useState, type FormEvent } from 'react'
import type { Role } from '../api/types'
import { useI18n } from '../i18n/I18n'
import { TeamPicker } from './TeamPicker'

const ROLES: Role[] = ['participant', 'judge', 'viewer']

interface Props {
  isJudge: boolean
  busy: boolean
  onError: (code: string) => void
  onSubmit: (name: string, role: Role, teamId: number | null) => void
}

export function Register({ isJudge, busy, onError, onSubmit }: Props) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role | null>(isJudge ? 'judge' : null)
  const [teamId, setTeamId] = useState<number | null>(null)

  const needsTeams = role === 'participant'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!role) return onError('invalid_role')
    if (needsTeams && teamId === null) return onError('team_required')
    onSubmit(name, role, needsTeams ? teamId : null)
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1 className="title">{t.login.newTitle}</h1>
      <label className="field">
        <span>{t.login.fullName}</span>
        <input value={name} onChange={(event) => setName(event.target.value)} dir="auto" autoComplete="name" maxLength={80} required autoFocus />
      </label>

      {isJudge ? <p className="lead">{t.login.judgeFound}</p> : (
        <fieldset className="stack-tight">
          <legend>{t.login.whoTitle}</legend>
          {ROLES.map((option) => (
            <label key={option} className="choice">
              <input type="radio" name="role" checked={role === option} onChange={() => setRole(option)} />
              <strong>{t.roles[option]}</strong><span>{t.login.roleHints[option]}</span>
            </label>
          ))}
        </fieldset>
      )}

      {needsTeams && <TeamPicker value={teamId} onChange={setTeamId} />}
      <button className="button button-dark" disabled={busy}>{t.login.start}</button>
    </form>
  )
}
