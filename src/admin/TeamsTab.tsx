import { useState, type FormEvent } from 'react'
import type { Team } from '../api/types'
import { useI18n } from '../i18n/I18n'
import { Dialog } from '../ui/Dialog'
import type { TabProps } from './AdminApp'

/** Returns a new order with the item at `index` moved by `offset`. */
function move(ids: number[], index: number, offset: number): number[] {
  const others = ids.filter((_, position) => position !== index)
  return others.toSpliced(index + offset, 0, ids[index]!)
}

export function TeamsTab({ state, api, busy, act }: TabProps) {
  const { t } = useI18n()
  const text = t.admin.teams
  const [newName, setNewName] = useState('')
  const [deleting, setDeleting] = useState<Team | null>(null)
  const ids = state.teams.map((team) => team.id)

  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (await act(() => api.saveTeam(null, newName))) setNewName('')
  }
  return (
    <>
      <p className="lead">{state.teams.length ? text.order : text.empty}</p>
      <ol className="plain-list">
        {state.teams.map((team, index) => (
          <li key={team.id}>
            <span className="rank">{index + 1}</span>
            <TeamNameForm key={team.name} team={team} busy={busy} onSave={(name) => act(() => api.saveTeam(team.id, name))} />
            <small>{text.members}: {state.users.filter((user) => user.teamId === team.id).length}</small>
            <button type="button" className="button button-line" aria-label={`${text.up}: ${team.name}`} disabled={busy || index === 0}
              onClick={() => void act(() => api.orderTeams(move(ids, index, -1)))}>↑</button>
            <button type="button" className="button button-line" aria-label={`${text.down}: ${team.name}`} disabled={busy || index === ids.length - 1}
              onClick={() => void act(() => api.orderTeams(move(ids, index, 1)))}>↓</button>
            <button type="button" className="link" aria-label={`${text.delete}: ${team.name}`} disabled={busy} onClick={() => setDeleting(team)}>{text.delete}</button>
          </li>
        ))}
      </ol>
      <form className="inline-form" onSubmit={(event) => void add(event)}>
        <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={text.name} aria-label={text.name} dir="auto" minLength={2} maxLength={60} required />
        <button className="button button-dark" disabled={busy}>{text.add}</button>
      </form>
      {deleting && (
        <Dialog title={text.deleteTitle(deleting.name)} onClose={() => setDeleting(null)}>
          <div className="dialog-actions">
            <button type="button" className="button button-line" onClick={() => setDeleting(null)}>{t.common.cancel}</button>
            <button type="button" className="button button-dark" disabled={busy}
              onClick={async () => { await act(() => api.deleteTeam(deleting.id)); setDeleting(null) }}>{text.delete}</button>
          </div>
        </Dialog>
      )}
    </>
  )
}

function TeamNameForm({ team, busy, onSave }: { team: Team; busy: boolean; onSave: (name: string) => Promise<boolean> }) {
  const { t } = useI18n()
  const [name, setName] = useState(team.name)
  return (
    <form className="inline-form grow" onSubmit={(event) => { event.preventDefault(); void onSave(name) }}>
      <input value={name} onChange={(event) => setName(event.target.value)} aria-label={t.admin.teams.name} dir="auto" minLength={2} maxLength={60} required />
      {name.trim() !== team.name && <button className="button button-dark" disabled={busy}>{t.common.save}</button>}
    </form>
  )
}
