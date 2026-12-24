import { useEffect, useRef, useState } from 'react'
import { CRITERIA, type Criterion, type Scores, type Team } from '../api/types'
import { useI18n } from '../i18n/I18n'
import { ScorePicker } from './ScorePicker'
import type { Draft } from './useDrafts'

const REVIEW_STEP = CRITERIA.length
/** Long enough to see the choice before the next question slides in. */
const ADVANCE_DELAY_MS = 320

interface Props {
  team: Team
  isOnStage: boolean
  rating: Scores | undefined
  draft: Draft | undefined
  busy: boolean
  onDraft: (draft: Draft) => void
  onSave: (scores: Scores) => void
  onLeave: () => void
}

const isComplete = (scores: Draft): scores is Scores => CRITERIA.every((criterion) => scores[criterion] !== undefined)
const firstMissing = (scores: Draft) => {
  const index = CRITERIA.findIndex((criterion) => scores[criterion] === undefined)
  return index === -1 ? REVIEW_STEP : index
}

export function RatingForm({ team, isOnStage, rating, draft, busy, onDraft, onSave, onLeave }: Props) {
  const { t } = useI18n()
  const scores: Draft = { ...rating, ...draft }
  const [step, setStep] = useState(() => firstMissing(scores))
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  const shouldFocus = useRef(false)
  useEffect(() => () => clearTimeout(advanceTimer.current), [])

  // The tapped button is replaced by the next question, so move focus there for keyboards and screen readers.
  useEffect(() => {
    if (shouldFocus.current) heading.current?.focus({ preventScroll: true })
    shouldFocus.current = false
  }, [step])

  const goTo = (next: number) => { clearTimeout(advanceTimer.current); setStep(next) }
  const pick = (criterion: Criterion, score: number) => {
    const next = { ...draft, [criterion]: score }
    onDraft(next)
    clearTimeout(advanceTimer.current)
    advanceTimer.current = setTimeout(() => {
      shouldFocus.current = true
      setStep(firstMissing({ ...rating, ...next }))
    }, ADVANCE_DELAY_MS)
  }

  const criterion = CRITERIA[step]
  return (
    <section className="rating">
      <button type="button" className="link" disabled={busy} onClick={onLeave}>{t.voter.allTeams}</button>
      <div>
        {isOnStage && <span className="label">{t.voter.onStage}</span>}
        <h1 className="title" dir="auto">{team.name}</h1>
      </div>

      <nav className="steps" aria-label={t.voter.review}>
        {CRITERIA.map((item, index) => (
          <button key={item} type="button" disabled={busy}
            aria-label={`${t.criteria[item].name}, ${scores[item] ? t.voter.scoreLabel(scores[item]) : t.voter.toRate}`}
            aria-current={index === step ? 'step' : undefined} className={scores[item] ? 'is-done' : undefined} onClick={() => goTo(index)} />
        ))}
      </nav>

      {criterion ? (
        <div key={criterion} className="question">
          <p className="label">{t.voter.step(step + 1)}</p>
          <h2 ref={heading} tabIndex={-1} className="display" lang="en">{t.criteria[criterion].name}</h2>
          <p className="lead">{t.criteria[criterion].question}</p>
          <ScorePicker value={scores[criterion]} onPick={(score) => pick(criterion, score)} />
        </div>
      ) : (
        <div className="question">
          <h2 ref={heading} tabIndex={-1} className="label">{t.voter.review}</h2>
          <ul className="review">
            {CRITERIA.map((item, index) => (
              <li key={item}>
                <button type="button" disabled={busy} onClick={() => goTo(index)}>
                  <span lang="en">{t.criteria[item].name}</span>
                  <span className="mini-bars" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((score) => <i key={score} className={score <= (scores[item] ?? 0) ? 'on' : undefined} />)}
                  </span>
                  <strong>{scores[item]}</strong>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="button button-blue button-wide" disabled={busy || !isComplete(scores)}
            onClick={() => { if (isComplete(scores)) onSave(scores) }}>
            {!isComplete(scores) ? t.voter.missing : rating ? t.voter.update : t.voter.submit}
          </button>
        </div>
      )}
    </section>
  )
}
