import { confirmWeek } from '../../db/week'
import { useT } from '../../i18n'
import type { WeekReviewCardProps } from './index'

/** "Last week: all cooked?" Yes confirms every planned day; Fix it opens last week. */
export function WeekReviewCard({ week, onFix, onToast }: WeekReviewCardProps) {
  const { t } = useT()
  const yes = async () => {
    try {
      await confirmWeek(week.weekStart)
      onToast(t('history.toast.confirmed'))
    } catch {
      onToast(t('history.error'))
    }
  }
  return (
    <section className="h-review" aria-label={t('history.review.title')}>
      <p className="h-review-q">{t('history.review.title')}</p>
      <div className="h-review-actions">
        <button type="button" className="btn" onClick={() => void yes()}>{t('history.review.yes')}</button>
        <button type="button" className="btn btn-quiet" onClick={onFix}>{t('history.review.fix')}</button>
      </div>
    </section>
  )
}
