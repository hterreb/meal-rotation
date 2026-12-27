import { updateSettings } from '../../db/settings'
import { useT, type TextKey } from '../../i18n'
import './chips.css'

const DAYS = [2, 3, 4] as const

/** Fridge limit for leftovers: Strict, Normal, Relaxed, each with its days and the guidance behind it (2 UK, 3 DE/CH, 4 US). */
export function FridgeChips({ value, labelledBy }: { value: 2 | 3 | 4; labelledBy: string }) {
  const { t } = useT()
  return (
    <div className="chips chips--3" role="radiogroup" aria-labelledby={labelledBy}>
      {DAYS.map((n) => (
        <label key={n} className={value === n ? 'chip chip--choice is-on' : 'chip chip--choice'}>
          <input type="radio" className="radio-cover" name={labelledBy} checked={value === n} onChange={() => void updateSettings({ fridgeDays: n })} />
          <span className="chip-day">{t(`settings.fridge.${n}` as TextKey)}</span>
          <span className="chip-budget">{t('settings.fridge.days', { n })} · {t(`settings.fridge.source.${n}` as TextKey)}</span>
        </label>
      ))}
    </div>
  )
}
