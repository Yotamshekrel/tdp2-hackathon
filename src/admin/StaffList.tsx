import { useState, type FormEvent } from 'react'
import type { StaffKind, StaffMember } from '../api/types'
import { useI18n } from '../i18n/I18n'
import { Dialog } from '../ui/Dialog'
import type { TabProps } from './AdminApp'

interface Props extends TabProps { kind: StaffKind; title: string; hint?: string }

export function StaffList({ state, api, busy, act, kind, title, hint }: Props) {
  const { t } = useI18n()
  const text = t.admin.people
  const [attuid, setAttuid] = useState('')
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState<StaffMember | null>(null)
  const people = state.staff.filter((person) => person.kind === kind)
  const hasRegistered = (person: StaffMember) => state.users.some((user) => user.attuid === person.attuid)

  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (await act(() => api.addStaff(attuid, kind, name))) { setAttuid(''); setName('') }
  }
  return (
    <section>
      <h2 className="subtitle">{title} ({people.length})</h2>
      {hint && <p>{hint}</p>}
      <ul className="plain-list">
        {people.map((person) => (
          <li key={person.attuid}>
            <span>
              <strong dir="auto">{person.name}</strong> <bdi>{person.attuid}</bdi>
              {kind === 'judge' && !hasRegistered(person) && <small> · {text.notRegistered}</small>}
            </span>
            <button type="button" className="link" disabled={busy} onClick={() => setRemoving(person)} aria-label={`${text.remove}: ${person.name}`}>{text.remove}</button>
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={(event) => void add(event)}>
        <input value={attuid} onChange={(event) => setAttuid(event.target.value)} placeholder="ATTUID" aria-label="ATTUID" dir="ltr"
          autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={12} required />
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder={text.name} aria-label={text.name} dir="auto" minLength={2} maxLength={80} required />
        <button className="button button-dark" disabled={busy}>{text.add}</button>
      </form>
      {removing && (
        <Dialog title={text.removeTitle(removing.name)} onClose={() => setRemoving(null)}>
          <p>{kind === 'judge' ? text.removeJudgeText : text.removeAdminText}</p>
          <div className="dialog-actions">
            <button type="button" className="button button-line" onClick={() => setRemoving(null)}>{t.common.cancel}</button>
            <button type="button" className="button button-dark" disabled={busy}
              onClick={async () => { await act(() => api.removeStaff(removing.attuid, kind)); setRemoving(null) }}>{text.remove}</button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
