import { useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/I18n'
import { Dialog } from '../ui/Dialog'
import { joinLink } from '../joinCode'
import type { TabProps } from './AdminApp'

const FULL_SHARE = 100

export function SettingsTab({ state, api, busy, act }: TabProps) {
  const { t } = useI18n()
  const text = t.admin.settings
  const [resetting, setResetting] = useState<'ratings' | 'all' | null>(null)
  return (
    <>
      {/* The key reloads the field when another admin saves a new weight. */}
      <WeightForm key={state.judgeWeight} state={state} api={api} busy={busy} act={act} />
      <JoinLink code={state.joinCode} />
      <section>
        <h2 className="subtitle">{text.reset}</h2>
        <p>{text.resetHint}</p>
        <div className="inline-form">
          <button type="button" className="button button-line" onClick={() => setResetting('ratings')}>{text.resetRatings}</button>
          <button type="button" className="button button-line" onClick={() => setResetting('all')}>{text.resetAll}</button>
        </div>
      </section>
      {resetting && (
        <Dialog title={text.resetTitle} onClose={() => setResetting(null)}>
          <p>{resetting === 'all' ? text.resetAllText : text.resetRatingsText}</p>
          <div className="dialog-actions">
            <button type="button" className="button button-line" onClick={() => setResetting(null)}>{t.common.cancel}</button>
            <button type="button" className="button button-dark" disabled={busy}
              onClick={async () => { await act(() => api.reset(resetting === 'all')); setResetting(null) }}>{text.resetConfirm}</button>
          </div>
        </Dialog>
      )}
    </>
  )
}

function WeightForm({ state, api, busy, act }: Pick<TabProps, 'state' | 'api' | 'busy' | 'act'>) {
  const { t } = useI18n()
  const text = t.admin.settings
  const [weight, setWeight] = useState(String(state.judgeWeight))
  const judgesShare = Number(weight) * state.activeJudges
  const isOver = judgesShare > FULL_SHARE
  const round = (value: number) => Math.round(value * 100) / 100

  const save = (event: FormEvent) => { event.preventDefault(); void act(() => api.setWeight(Number(weight))) }
  return (
    <section>
      <h2 className="subtitle">{text.weight}</h2>
      <p>{text.weightHint}</p>
      <form className="inline-form" onSubmit={save}>
        <span className="percent" dir="ltr">
          <input type="number" min={0} max={100} step={0.5} value={weight} onChange={(event) => setWeight(event.target.value)} aria-label={text.weight} required />%
        </span>
        <button className="button button-dark" disabled={busy || isOver || Number(weight) === state.judgeWeight}>{t.common.save}</button>
      </form>
      {isOver ? <p className="warning" role="alert">{text.over}</p> : (
        <div className="share-bar">
          {judgesShare > 0 && <div className="share-judges" style={{ flexGrow: judgesShare }}><strong>{round(judgesShare)}%</strong> {text.judgesShare(state.activeJudges)}</div>}
          {judgesShare < FULL_SHARE && <div className="share-crowd" style={{ flexGrow: FULL_SHARE - judgesShare }}><strong>{round(FULL_SHARE - judgesShare)}%</strong> {text.crowdShare}</div>}
        </div>
      )}
    </section>
  )
}

function JoinLink({ code }: { code: string | null }) {
  const { t } = useI18n()
  const text = t.admin.settings
  const [isCopied, setIsCopied] = useState(false)
  const link = joinLink(code)
  const copy = () => navigator.clipboard.writeText(link).then(() => setIsCopied(true), (error) => console.warn('Copy failed', error))
  return (
    <section>
      <h2 className="subtitle">{text.link}</h2>
      <p>{text.linkHint}</p>
      <div className="inline-form">
        <input readOnly dir="ltr" value={link} aria-label={text.link} onFocus={(event) => event.target.select()} />
        <button type="button" className="button button-dark" onClick={() => void copy()}>{isCopied ? text.copied : text.copy}</button>
      </div>
    </section>
  )
}
