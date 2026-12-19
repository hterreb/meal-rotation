import type { Weekday } from '../../db/types'

export interface LogLeftoverSheetProps {
  /** After cooking: the day's recipe. By hand: unset, the sheet asks for a recipe or a typed name. */
  recipeId?: string
  title?: string
  /** Default today; up to 7 days back. */
  cookedOn?: string
  weekStart?: string
  weekday?: Weekday
  /** Portions to start with: 0 after cooking, the extra portions after a double or triple batch. */
  initialPortions?: number
  /** 'after' = "Any left over?" after a day is marked cooked; 'manual' = Add button in the Leftovers view. */
  mode: 'after' | 'manual'
  onClose: () => void
}

// STUB: the Leftovers-view agent replaces this body. The props are the contract the Week tab codes against.
export function LogLeftoverSheet(_p: LogLeftoverSheetProps) {
  return null
}
