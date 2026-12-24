import { useCallback, useState } from 'react'
import { AdminApp } from './admin/AdminApp'
import { publicApi } from './api/client'
import type { Session } from './api/types'
import { Login } from './login/Login'
import { SESSION_KEY, readSession, write } from './storage'
import { VoterApp } from './voter/VoterApp'

export function App() {
  const [session, setSession] = useState<Session | null>(readSession)
  const [notice, setNotice] = useState<string | null>(null)

  const signIn = useCallback((next: Session) => {
    write(SESSION_KEY, next)
    setNotice(null)
    setSession(next)
  }, [])

  /** `reason` is an error code to show on the sign-in screen when the server ended the session. */
  const signOut = useCallback((reason?: string) => {
    if (session) publicApi.logout(session.token).catch((error) => console.warn('Logout failed', error))
    write(SESSION_KEY, null)
    setNotice(reason ?? null)
    setSession(null)
  }, [session])

  if (!session) return <Login notice={notice} onSignIn={signIn} />
  const Screen = session.isAdmin ? AdminApp : VoterApp
  return <Screen key={session.token} token={session.token} onSignOut={signOut} />
}
