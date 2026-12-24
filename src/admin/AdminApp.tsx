import { useCallback, useEffect, useMemo, useState } from 'react'
import { createAdminApi, errorCode, type AdminApi } from '../api/client'
import type { AdminState } from '../api/types'
import { usePolling } from '../api/usePolling'
import { useErrorText, useI18n } from '../i18n/I18n'
import { Header } from '../ui/Header'
import { LiveTab } from './LiveTab'
import { LogTab } from './LogTab'
import { PeopleTab } from './PeopleTab'
import { ResultsTab } from './ResultsTab'
import { SettingsTab } from './SettingsTab'
import { TeamsTab } from './TeamsTab'

const TABS = { live: LiveTab, results: ResultsTab, people: PeopleTab, teams: TeamsTab, settings: SettingsTab, log: LogTab }
export type TabName = keyof typeof TABS

export interface TabProps {
  state: AdminState
  api: AdminApi
  busy: boolean
  /** Text of the last failed action, for dialogs that cover the page message. */
  error: string | null
  /** Runs an admin action, reports errors and reloads. Resolves to true when it worked. */
  act: (action: () => Promise<unknown>) => Promise<boolean>
  openTab: (tab: TabName) => void
}

interface Props { token: string; onSignOut: (reason?: string) => void }

export function AdminApp({ token, onSignOut }: Props) {
  const { t } = useI18n()
  const errorText = useErrorText()
  const api = useMemo(() => createAdminApi(token), [token])
  const { data: state, error: pollError, refresh } = usePolling(api.state)
  const [tab, setTab] = useState<TabName>('live')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (pollError === 'not_admin') onSignOut(pollError)
  }, [pollError, onSignOut])

  const act = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true)
    setActionError(null)
    try {
      await action()
      return true
    } catch (cause) {
      setActionError(errorCode(cause))
      return false
    } finally {
      await refresh()
      setBusy(false)
    }
  }, [refresh])

  const openTab = (next: TabName) => { setActionError(null); setTab(next) }
  const waiting = state?.users.filter((user) => user.status === 'pending').length ?? 0
  const Tab = TABS[tab]

  return (
    <div className="page page-cream">
      <Header who={state ? `${state.me} · ${t.roles.admin}` : undefined} onLogout={() => onSignOut()} />
      <nav className="tabs" aria-label={t.admin.title}>
        {(Object.keys(TABS) as TabName[]).map((name) => (
          <button key={name} type="button" aria-current={name === tab ? 'page' : undefined} onClick={() => openTab(name)}>
            {t.admin.tabs[name]}
            {name === 'people' && waiting > 0 && <span className="count">{waiting}</span>}
          </button>
        ))}
      </nav>
      {pollError && <p className="notice" role="status">{pollError === 'network' ? t.common.offline : errorText(pollError)}</p>}
      {actionError && <p className="notice notice-error" role="alert">{errorText(actionError)}</p>}
      <main className="admin">
        {state ? <Tab state={state} api={api} busy={busy} error={errorText(actionError) ?? null} act={act} openTab={openTab} /> : <p className="lead">{t.common.loading}</p>}
      </main>
    </div>
  )
}
