import type { AdminState, LogEntry } from '../api/types'
import { useI18n } from '../i18n/I18n'
import type { TabProps } from './AdminApp'
import { teamName } from './selectors'

function describe(state: AdminState, { details }: LogEntry): string {
  const team = typeof details.teamId === 'number' ? teamName(state, details.teamId) : ''
  const weight = typeof details.weight === 'number' ? `${details.weight}%` : ''
  return [details.attuid, details.kind, details.role, details.name ?? team, weight].filter(Boolean).join(' · ')
}

export function LogTab({ state }: TabProps) {
  const { t, language } = useI18n()
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'medium' })
  if (state.log.length === 0) return <p>{t.admin.log.empty}</p>
  return (
    <div className="table-wrap">
      <table>
        <tbody>
          {state.log.map((entry) => (
            <tr key={entry.id}>
              <td>{time.format(new Date(entry.at))}</td>
              <td><bdi>{entry.actor}</bdi></td>
              <th scope="row">{t.admin.log.actions[entry.action] ?? entry.action}</th>
              <td dir="auto">{describe(state, entry)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
