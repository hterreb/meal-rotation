// The week's title row (nutrition spec §7): score, label capsule, split, and "4 of 6 checks" that opens the list.
// Read-only and the same for a Rich week as for a Light one: no warning colours (§9).
import { useState } from 'react'
import { MenuSheet } from '../../components/MenuSheet'
import type { PlannedDay } from '../../db/types'
import type { BalanceInput } from '../../domain/balance'
import { useT, type TextKey } from '../../i18n'
import { NutritionCapsule } from './NutritionCapsule'
import { formatScore, summariseWeek } from './weekSummary'
import './nutrition.css'

const Tick = ({ met }: { met: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ws-tick">
    <circle cx="12" cy="12" r="9" />
    {met && <path d="M8 12.5l3 3 5-6" />}
  </svg>
)

/** `days`: the days as they count as dinners (a past week: through pastDinners). Renders nothing when the week has no dinner. */
export function WeekScore({ days, balance }: { days: readonly PlannedDay[]; balance: BalanceInput }) {
  const { t, lang } = useT()
  const [open, setOpen] = useState(false)
  const s = summariseWeek(days, balance)
  if (s.dinners === 0) return null
  const split = t('nutrition.week.split', s.split)
  return (
    <div className="ws" role="group" aria-label={t('nutrition.checks.title')}>
      <p className="ws-line">
        {s.score !== undefined && s.label ? (
          <>
            <strong className="ws-score">{formatScore(s.score, lang)}</strong>
            <NutritionCapsule label={s.label} />
            <span className="ws-split">{split}</span>
          </>
        ) : (
          <span className="ws-split">{t('nutrition.week.notEnough')}</span>
        )}
        {s.checks.length > 0 && (
          <button type="button" className="ws-checks" aria-label={t('nutrition.week.checks.aria', { met: s.met, total: s.checks.length })} onClick={() => setOpen(true)}>
            {t('nutrition.week.checks', { met: s.met, total: s.checks.length })}
          </button>
        )}
      </p>
      <p className="ws-basis">{t('nutrition.week.basis')}</p>
      {open && (
        <MenuSheet title={t('nutrition.checks.title')} onClose={() => setOpen(false)}>
          <ul className="ws-list">
            {s.checks.map((c) => (
              <li key={c.check} className={c.met ? 'is-met' : undefined}>
                <Tick met={c.met} />
                <span>{t(`nutrition.checkText.${c.check}` as TextKey)}</span>
                <span className="ws-sr">{t(c.met ? 'nutrition.checks.met' : 'nutrition.checks.open')}</span>
              </li>
            ))}
          </ul>
          <p className="ws-basis">{t('nutrition.week.basis')}</p>
          <button type="button" className="menu-cancel" onClick={() => setOpen(false)}>{t('nutrition.checks.close')}</button>
        </MenuSheet>
      )}
    </div>
  )
}
