import { useI18n } from '../i18n/I18n'

const SCORES = [1, 2, 3, 4, 5]

/** Five rising bars. Picking 4 fills the first four. */
export function ScorePicker({ value, onPick }: { value: number | undefined; onPick: (score: number) => void }) {
  const { t } = useI18n()
  return (
    <div>
      <div className="score-picker">
        {SCORES.map((score) => (
          <button key={score} type="button" data-score={score} aria-label={t.voter.scoreLabel(score)} aria-pressed={value === score}
            className={value !== undefined && score <= value ? 'on' : undefined} onClick={() => onPick(score)}>
            <span>{score}</span>
          </button>
        ))}
      </div>
      <div className="score-ends"><span>{t.voter.lowest}</span><span>{t.voter.highest}</span></div>
    </div>
  )
}
