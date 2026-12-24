import { useState, type FormEvent } from 'react'
import { errorCode, publicApi } from '../api/client'
import type { Lookup, Session } from '../api/types'
import { useErrorText, useI18n } from '../i18n/I18n'
import { Header } from '../ui/Header'
import { Register } from './Register'

type Step = 'attuid' | 'choose' | 'password' | 'register'
interface Props { notice: string | null; onSignIn: (session: Session) => void }

export function Login({ notice, onSignIn }: Props) {
  const { t } = useI18n()
  const errorText = useErrorText()
  const [step, setStep] = useState<Step>('attuid')
  const [attuid, setAttuid] = useState('')
  const [password, setPassword] = useState('')
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const [error, setError] = useState<string | null>(notice)
  const [busy, setBusy] = useState(false)

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (cause) {
      setError(errorCode(cause))
    } finally {
      setBusy(false)
    }
  }
  const goTo = (next: Step) => { setError(null); setStep(next) }

  const continueAsVoter = async (found: Lookup) => {
    if (!found.isRegistered) return goTo('register')
    onSignIn({ ...(await publicApi.login(attuid)), isAdmin: false })
  }
  const submitAttuid = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const found = await publicApi.lookup(attuid)
      setLookup(found)
      if (found.isAdmin) setStep('choose')
      else await continueAsVoter(found)
    })
  }
  const submitPassword = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => onSignIn({ ...(await publicApi.adminLogin(attuid, password)), isAdmin: true }))
  }

  return (
    <div className="page page-blue">
      <Header />
      <main className="login">
        {step === 'attuid' && (
          <form onSubmit={submitAttuid} className="stack">
            <h1 className="display">{t.login.title}</h1>
            <p className="lead">{t.login.intro}</p>
            <label className="field">
              <span>{t.login.attuid}</span>
              <input value={attuid} onChange={(event) => setAttuid(event.target.value)} dir="ltr" name="username" autoComplete="username"
                autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={12} required autoFocus />
            </label>
            <button className="button button-dark" disabled={busy}>{t.login.continue}</button>
          </form>
        )}

        {step === 'choose' && lookup && (
          <div className="stack">
            <h1 className="title">{t.login.howTitle}</h1>
            <button type="button" className="choice" onClick={() => goTo('password')}>
              <strong>{t.login.asAdmin}</strong><span>{t.login.asAdminHint}</span>
            </button>
            <button type="button" className="choice" disabled={busy} onClick={() => void run(() => continueAsVoter(lookup))}>
              <strong>{lookup.isJudge ? t.login.asJudge : t.login.asViewer}</strong><span>{t.login.asVoterHint}</span>
            </button>
          </div>
        )}

        {step === 'password' && (
          <form onSubmit={submitPassword} className="stack">
            <h1 className="title">{t.login.asAdmin}</h1>
            <input type="hidden" name="username" value={attuid} autoComplete="username" />
            <label className="field">
              <span>{t.login.password}</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} dir="ltr"
                autoComplete="current-password" required autoFocus />
            </label>
            <button className="button button-dark" disabled={busy}>{t.login.signIn}</button>
          </form>
        )}

        {step === 'register' && lookup && (
          <Register isJudge={lookup.isJudge} busy={busy} onError={setError}
            onSubmit={(name, role, teamId) =>
              void run(async () => onSignIn({ ...(await publicApi.register(attuid, name, role, teamId)), isAdmin: false }))} />
        )}

        <p className="form-error" role="alert">{errorText(error)}</p>
        {step !== 'attuid' && <button type="button" className="link" onClick={() => goTo('attuid')}>{t.common.back}</button>}
      </main>
    </div>
  )
}
