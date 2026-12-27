import { confirmWeek } from '../../db/week'
import { outcomeOf } from '../../domain/weeks'
import { useT } from '../../i18n'
import type { WeekReviewCardProps } from './index'

/** The weekly question about the last ended week. Either button answers it; "Change or add leftovers" also opens that week. */
export function WeekReviewCard({ week, onFix, onToast }: WeekReviewCardProps) {
  const { t, plural } = useT()
  const outcomes = week.plan.days.map((d) => outcomeOf(d, true)) // the week has ended
  const cooked = outcomes.filter((o) => o === 'cooked' || o === 'other').length
  const open = outcomes.filter((o) => o === 'unconfirmed').length // planned leftovers nobody ticked
  const answer = async (then: () => void) => {
    try {
      await confirmWeek(week.weekStart)
      then()
    } catch {
      onToast(t('history.error'))
    }
  }
  return (
    <section className="h-review" aria-label={t('history.review.title')}>
      <p className="h-review-q">{t('history.review.title')}</p>
      {cooked > 0 && <p className="h-review-line">{plural('history.review.cooked', cooked)}</p>}
      {open > 0 && <p className="h-review-line">{plural('history.review.open', open)}</p>}
      <div className="h-review-actions">
        <button type="button" className="btn" onClick={() => void answer(() => onToast(t('history.toast.confirmed')))}>{t('history.review.yes')}</button>
        <button type="button" className="btn btn-quiet" onClick={() => void answer(onFix)}>{t('history.review.fix')}</button>
      </div>
    </section>
  )
}
