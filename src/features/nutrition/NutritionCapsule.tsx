// The label (nutrition spec §6): a capsule with three dots in a row. One dot is lit: left Light, middle Medium, right Rich.
// Position carries the meaning, colour repeats it, the word shows where there is room (not in `compact`).
import type { NutritionLabel } from '../../domain/nutrition'
import { useT, type TextKey } from '../../i18n'
import type { CapsuleProps } from './useNutrition'
import './nutrition.css'

const POSITION: Record<NutritionLabel, number> = { light: 0, medium: 1, rich: 2 }

export interface NutritionCapsuleProps extends CapsuleProps {
  /** Dots only, no word: for cards. */
  compact?: boolean
  className?: string
}

export function NutritionCapsule({ label, kcal, showKcal, compact, className }: NutritionCapsuleProps) {
  const { t } = useT()
  const word = t(`nutrition.label.${label}` as TextKey)
  const aria = kcal === undefined ? t('nutrition.label.ariaNoKcal', { label: word }) : t('nutrition.label.aria', { label: word, kcal })
  return (
    <span className={['n-label', compact ? 'n-label--compact' : '', className].filter(Boolean).join(' ')} role="img" aria-label={aria}>
      <span className={`n-capsule n-capsule--${label}`} aria-hidden="true">
        {[0, 1, 2].map((i) => <span key={i} className={i === POSITION[label] ? 'n-dot is-lit' : 'n-dot'} />)}
      </span>
      {!compact && <span className="n-word" aria-hidden="true">{word}</span>}
      {showKcal && kcal !== undefined && <span className="n-kcal" aria-hidden="true">{t('nutrition.card.kcal', { kcal })}</span>}
    </span>
  )
}
