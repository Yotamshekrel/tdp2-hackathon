import { useState } from 'react'
import type { UserChanges } from '../api/client'
import type { AdminUser } from '../api/types'
import { useI18n } from '../i18n/I18n'
import { Dialog } from '../ui/Dialog'
import type { TabProps } from './AdminApp'
import { EditUserDialog } from './EditUserDialog'
import { StaffList } from './StaffList'
import { teamName } from './selectors'

const toChanges = (user: AdminUser): UserChanges =>
  ({ name: user.name, role: user.role, teamId: user.teamId, blocked: user.status === 'blocked' })

export function PeopleTab(props: TabProps) {
  const { state, api, busy, error, act } = props
  const { t } = useI18n()
  const text = t.admin.people
  const [search, setSearch] = useState('')
  // ATTUIDs, not copies, so another admin's change is never overwritten with old data.
  const [editingId, setEditing] = useState<string | null>(null)
  const [blockingId, setBlocking] = useState<string | null>(null)
  const editing = state.users.find((user) => user.attuid === editingId)
  const blocking = state.users.find((user) => user.attuid === blockingId)

  const waiting = state.users.filter((user) => user.status === 'pending')
  const query = search.trim().toLowerCase()
  const shown = state.users.filter((user) => user.name.toLowerCase().includes(query) || user.attuid.includes(query))
  const openTeamsFor = (user: AdminUser) => state.teams.filter((team) => team.isOpen && team.id !== user.teamId)
  const ratedCount = (user: AdminUser) => openTeamsFor(user)
    .filter((team) => state.ratings.some((rating) => rating.attuid === user.attuid && rating.teamId === team.id)).length
  const update = (user: AdminUser, changes: Partial<UserChanges>) =>
    act(() => api.updateUser(user.attuid, { ...toChanges(user), ...changes }))

  return (
    <>
      {waiting.length > 0 && (
        <section className="warning">
          <h2 className="subtitle">{text.waiting}</h2>
          <ul className="plain-list">
            {waiting.map((user) => (
              <li key={user.attuid}>
                <span><strong dir="auto">{user.name}</strong> <bdi>{user.attuid}</bdi></span>
                <button type="button" className="button button-dark" disabled={busy} onClick={() => void act(() => api.approveJudge(user.attuid))}>{text.approve}</button>
                <button type="button" className="button button-line" disabled={busy} onClick={() => void update(user, { role: 'viewer' })}>{text.asViewer}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="section-head">
        <h2 className="subtitle">{text.registered} ({state.users.length})</h2>
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text.search} aria-label={text.search} />
      </div>
      {shown.length === 0 ? <p>{state.users.length ? text.noMatch : text.empty}</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>{text.name}</th><th>ATTUID</th><th>{text.role}</th><th>{text.team}</th><th>{text.rated}</th><th>{text.status}</th><th /></tr></thead>
            <tbody>
              {shown.map((user) => (
                <tr key={user.attuid} className={user.status === 'blocked' ? 'is-blocked' : undefined}>
                  <th scope="row" dir="auto">{user.name}</th>
                  <td><bdi>{user.attuid}</bdi></td>
                  <td>{t.roles[user.role]}</td>
                  <td dir="auto">{teamName(state, user.teamId)}</td>
                  <td>{ratedCount(user)}/{openTeamsFor(user).length}</td>
                  <td>{text[user.status]}</td>
                  <td className="actions">
                    <button type="button" className="link" disabled={busy} onClick={() => setEditing(user.attuid)}>{t.common.edit}</button>
                    {user.status === 'blocked'
                      ? <button type="button" className="link" disabled={busy} onClick={() => void update(user, { blocked: false })}>{text.restore}</button>
                      : <button type="button" className="link" disabled={busy} onClick={() => setBlocking(user.attuid)}>{text.block}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="two-columns">
        <StaffList {...props} kind="judge" title={text.judgesList} hint={text.listHint} />
        <StaffList {...props} kind="admin" title={text.adminsList} />
      </div>

      {editing && (
        <EditUserDialog user={editing} teams={state.teams} busy={busy} error={error} onClose={() => setEditing(null)}
          onSave={async (changes) => { if (await update(editing, changes)) setEditing(null) }} />
      )}
      {blocking && (
        <Dialog title={text.blockTitle(blocking.name)} onClose={() => setBlocking(null)}>
          <p>{text.blockText}</p>
          <div className="dialog-actions">
            <button type="button" className="button button-line" onClick={() => setBlocking(null)}>{t.common.back}</button>
            <button type="button" className="button button-dark" disabled={busy}
              onClick={async () => { await update(blocking, { blocked: true }); setBlocking(null) }}>{text.block}</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
