// Effort from total time (minutes): one rule for the app and the Worker.
import type { Effort } from '../db/types'

/** Up to 30 minutes is quick, 60 and more is slow. */
export function effortFromTime(totalTime: number | undefined): Effort | undefined {
  if (totalTime === undefined) return undefined
  return totalTime <= 30 ? 'quick' : totalTime >= 60 ? 'slow' : 'normal'
}
