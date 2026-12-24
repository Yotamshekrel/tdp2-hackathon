import { useEffect, useRef, useState } from 'react'
import { errorCode } from '../api/client'
import type { Scores, VoterState } from '../api/types'
import { useErrorText, useI18n } from '../i18n/I18n'
import { Message } from './Message'
import { RatingForm } from './RatingForm'
import { TeamList } from './TeamList'
import { useDrafts } from './useDrafts'

interface Props {
  state: VoterState
  rate: (teamId: number, scores: Scores) => Promise<unknown>
  refresh: () => Promise<void>
}

export function VoterScreen({ state, rate, refresh }: Props) {
  const { t } = useI18n()
  const errorText = useErrorText()
  const { me, teams, ratings, currentTeamId } = state
  const { drafts, setDraft } = useDrafts(me.attuid, state.round)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [savedTeam, setSavedTeam] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** The team on stage that this voter was already taken to, or chose to leave. */
  const followedId = useRef<number | null>(null)
  /** Counts as rated even if the refresh after saving failed. */
  const lastSavedId = useRef<number | null>(null)

  const selected = teams.find((team) => team.id === selectedId && team.isOpen && team.id !== me.teamId)
  const current = teams.find((team) => team.id === currentTeamId)
  const isCurrentToRate = current !== undefined && current.isOpen && current.id !== me.teamId &&
    current.id !== lastSavedId.current && !ratings.some((rating) => rating.teamId === current.id)
  const isMidRating = isSaving || (selected !== undefined && drafts[selected.id] !== undefined)

  // Like Kahoot: a new team on stage takes everyone along, except people in the middle of a rating.
  // They stay "not followed", so they move as soon as they finish.
  useEffect(() => {
    if (isMidRating || followedId.current === currentTeamId) return
    followedId.current = currentTeamId
    if (currentTeamId === null) lastSavedId.current = null
    setSelectedId(isCurrentToRate ? currentTeamId : null)
  })

  const choose = (teamId: number | null) => {
    followedId.current = currentTeamId
    setSavedTeam(null)
    setSaveError(null)
    setSelectedId(teamId)
  }

  const save = async (teamId: number, teamName: string, scores: Scores) => {
    setIsSaving(true)
    setSaveError(null)
    try {
      await rate(teamId, scores)
      lastSavedId.current = teamId
      followedId.current = null
      setDraft(teamId, null)
      setSavedTeam(teamName)
      setSelectedId(null)
    } catch (cause) {
      setSaveError(errorCode(cause))
    }
    await refresh()
    setIsSaving(false)
  }

  const notices = (
    <>
      {savedTeam && <p className="notice notice-good" role="status">{t.voter.saved(savedTeam)}</p>}
      {saveError && <p className="notice" role="alert">{t.voter.notSaved} {errorText(saveError)}</p>}
    </>
  )
  if (state.votingClosed) return <Message title={t.voter.closedTitle} text={t.voter.closedText} notice={notices} />
  if (me.status === 'pending') return <Message title={t.voter.pendingTitle} text={t.voter.pendingText} />
  if (!teams.some((team) => team.isOpen)) {
    return <Message label={t.voter.hello(me.name)} title={t.voter.waitTitle} text={t.voter.waitText} notice={notices} />
  }
  if (!selected) return <main className="voter">{notices}<TeamList state={state} onSelect={choose} /></main>

  return (
    <main className="voter">
      {notices}
      {isCurrentToRate && current.id !== selected.id && (
        <div className="banner" role="status">
          <strong>{t.voter.nowOnStage(current.name)}</strong>
          <button type="button" className="button button-dark" disabled={isSaving} onClick={() => choose(current.id)}>{t.voter.goThere}</button>
        </div>
      )}
      <RatingForm
        key={selected.id}
        team={selected}
        isOnStage={selected.id === currentTeamId}
        rating={ratings.find((rating) => rating.teamId === selected.id)}
        draft={drafts[selected.id]}
        busy={isSaving}
        onDraft={(draft) => { setSavedTeam(null); setDraft(selected.id, draft) }}
        onSave={(scores) => void save(selected.id, selected.name, scores)}
        onLeave={() => choose(null)}
      />
    </main>
  )
}
