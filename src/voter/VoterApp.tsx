import { useEffect, useMemo } from 'react'
import { createVoterApi } from '../api/client'
import { usePolling } from '../api/usePolling'
import { useErrorText, useI18n } from '../i18n/I18n'
import { Header } from '../ui/Header'
import { Message } from './Message'
import { VoterScreen } from './VoterScreen'

const SESSION_ENDED = ['invalid_session', 'blocked']

interface Props { token: string; onSignOut: (reason?: string) => void }

export function VoterApp({ token, onSignOut }: Props) {
  const { t } = useI18n()
  const errorText = useErrorText()
  const api = useMemo(() => createVoterApi(token), [token])
  const { data: state, error, refresh } = usePolling(api.state)

  useEffect(() => {
    if (error && SESSION_ENDED.includes(error)) onSignOut(error)
  }, [error, onSignOut])

  return (
    <div className="page page-ink">
      <Header who={state ? `${state.me.name} · ${t.roles[state.me.role]}` : undefined} onLogout={() => onSignOut()} />
      {error && <p className="notice" role="status">{error === 'network' ? t.common.offline : errorText(error)}</p>}
      {state ? <VoterScreen state={state} rate={api.rate} refresh={refresh} /> : <Message text={t.common.loading} />}
    </div>
  )
}
