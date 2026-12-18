import type { Weekday } from '../db/types'
import { useT, weekdayName } from '../i18n'
import { StarIcon } from './icons'

const COLOURS: Record<Weekday, string> = {
  1: 'var(--tomato)', 2: 'var(--carrot)', 3: 'var(--corn)', 4: 'var(--basil)', 5: 'var(--blueberry)', 6: 'var(--aubergine)', 7: 'var(--beetroot)',
}

export interface MagnetProps {
  weekday: Weekday
  size?: 'md' | 'sm' | 'xs'
  today?: boolean
  /** A card is being carried close: swell 15%. */
  pull?: boolean
  /** Hollow: a skipped day. */
  off?: boolean
  /** Best fit for the card being carried. */
  star?: boolean
  className?: string
}

/** A weekday magnet: colour plus two letters. Magnets never move. */
export function Magnet({ weekday, size = 'md', today, pull, off, star, className = '' }: MagnetProps) {
  const { lang, t } = useT()
  const letters = weekdayName(lang, weekday, 'short').replace(/\./g, '').slice(0, 2)
  const cls = ['magnet', `magnet--${size}`, today && 'is-today', pull && 'is-pull', off && 'is-off', className].filter(Boolean).join(' ')
  return (
    <span className={cls} style={{ ['--m' as string]: COLOURS[weekday] }} aria-hidden="true">
      {letters}
      {star && (
        <span className="magnet-star" title={t('week.bestDay', { recipe: '' }).trim()}>
          <StarIcon />
        </span>
      )}
    </span>
  )
}
