import { useState, type FormEvent } from 'react'
import type { UserChanges } from '../api/client'
import type { AdminUser, Role, Team } from '../api/types'
import { useI18n } from '../i18n/I18n'
import { Dialog } from '../ui/Dialog'

const ROLES: Role[] = ['participant', 'judge', 'viewer']

interface Props {
  user: AdminUser
  teams: Team[]
  busy: boolean
  error: string | null
  onClose: () => void
  onSave: (changes: Partial<UserChanges>) => Promise<void>
}

export function EditUserDialog({ user, teams, busy, error, onClose, onSave }: Props) {
  const { t } = useI18n()
  const text = t.admin.people
  const [name, setName] = useState(user.name)
  const [role, setRole] = useState<Role>(user.role)
  const [teamId, setTeamId] = useState(user.teamId)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void onSave({ name, role, teamId: role === 'participant' ? teamId : null })
  }
  return (
    <Dialog title={user.attuid} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="field"><span>{text.name}</span>
          <input value={name} onChange={(event) => setName(event.target.value)} dir="auto" minLength={2} maxLength={80} required />
        </label>
        <label className="field"><span>{text.role}</span>
          <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {ROLES.map((option) => <option key={option} value={option}>{t.roles[option]}</option>)}
          </select>
        </label>
        {role === 'participant' && (
          <label className="field"><span>{text.team}</span>
            <select value={teamId ?? ''} onChange={(event) => setTeamId(Number(event.target.value))} required>
              <option value="" disabled />
              {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
            <small>{text.moveHint}</small>
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-line" onClick={onClose}>{t.common.cancel}</button>
          <button className="button button-dark" disabled={busy}>{t.common.save}</button>
        </div>
      </form>
    </Dialog>
  )
}
