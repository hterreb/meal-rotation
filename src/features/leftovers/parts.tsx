// Small shared leftover parts. The Leftovers-view agent may restyle them and add the place outline icon (§10); keep the props.
import type { Place } from '../../db/types'
import { useT } from '../../i18n'

/** A place written as a word (icon to follow), in Ink. No new colours. */
export function PlaceTag({ place }: { place: Place }) {
  const { t } = useT()
  return <span className="lo-place">{t(`leftovers.place.${place}`)}</span>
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
