// Small shared leftover parts: the place tag with its outline icon (§10), the portion stepper, the text helpers bound to the language.
import type { Place } from '../../db/types'
import { formatDate, useT, type TextKey } from '../../i18n'
import type { Tr } from './helpers'
import './leftovers.css'

const icon = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

/** Small outline icons, drawn in the text colour (Ink). */
export function PlaceIcon({ place }: { place: Place }) {
  return (
    <svg {...icon} className="lo-place-icon">
      {place === 'fridge' && <path d="M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM6 10h12M9 6v2M9 13v3" />}
      {place === 'freezer' && <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 6.5l2.5-2M9.5 19.5L12 17.5l2.5 2" />}
      {place === 'kitchen' && <path d="M4 11l8-6 8 6M6 10v9h12v-9M10 19v-5h4v5" />}
    </svg>
  )
}

/** A place written as a word with a small outline icon, in Ink. No new colours. */
export function PlaceTag({ place }: { place: Place }) {
  const { t } = useT()
  return (
    <span className="lo-place">
      <PlaceIcon place={place} />
      {t(`leftovers.place.${place}`)}
    </span>
  )
}

/** Whole portions from min to max (spec §4: 1..20; the after-cooking sheet starts at 0). */
export function PortionStepper({ value, onChange, min = 0, max = 20 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const { t, plural } = useT()
  return (
    <div className="lo-stepper" role="group" aria-label={t('leftovers.label')}>
      <button type="button" className="icon-btn" aria-label={t('leftovers.portions.less')} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span aria-live="polite">{plural('leftovers.portions', value)}</span>
      <button type="button" className="icon-btn" aria-label={t('leftovers.portions.more')} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  )
}

/** The language-bound text functions of helpers.ts. */
export function useTr(): Tr {
  const { t, plural, lang } = useT()
  return { t: (k, p) => t(k as TextKey, p), plural, date: (d) => formatDate(lang, d, { day: 'numeric', month: 'short' }) }
}
