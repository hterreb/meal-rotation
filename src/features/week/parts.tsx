import { useEffect, useState } from 'react'

/** Light haptic tick where the platform has one (not iOS Safari). */
export function buzz(ms: number): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms)
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

export { RecipeThumb as Thumb, minutesText } from '../../components/RecipeCard'

/** dnd-kit gives an x/y offset; this is its CSS form (no extra dependency needed). */
export function translateOf(t: { x: number; y: number; scaleX?: number; scaleY?: number } | null): string | undefined {
  return t ? `translate3d(${Math.round(t.x)}px, ${Math.round(t.y)}px, 0) scale(${t.scaleX ?? 1}, ${t.scaleY ?? 1})` : undefined
}

/** Check mark for the Cooked / Eaten tick on a day card. Same outline style as the shared icons. */
export const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)
