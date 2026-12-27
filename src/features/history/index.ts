// Weeks overview, past weeks, week review, recipe history, Away and Something else (weeks spec §4-§7). The prop types live here; the components import them.
import type { CookedBatch, DateKey, Leftover, Recipe } from '../../db/types'
import type { BalanceInput } from '../../domain/balance'
import type { BoardWeek } from '../../domain/weeks'

/** Shared toast hook of the Week tab: text plus an optional Undo. */
export type ShowToast = (text: string, undo?: () => void) => void

export interface WeeksOverviewProps {
  /** Oldest first, from boardWeeks. */
  weeks: readonly BoardWeek[]
  currentWeekStart: string
  todayKey: DateKey
  locale: string
  recipes: ReadonlyMap<string, Recipe>
  leftovers: ReadonlyMap<string, Leftover>
  onOpenWeek: (weekStart: string) => void
  onClose: () => void
}
export { WeeksOverview } from './WeeksOverview'

export interface AwaySheetProps {
  initialFrom?: DateKey
  today: DateKey
  /** Optional last date the picker allows. Unset = no limit (decided 19 December 2026: the board has no horizon). */
  lastDay?: DateKey
  onClose: () => void
  onSaved?: (count: number) => void
}
export { AwaySheet } from './AwaySheet'

export interface SomethingElseSheetProps {
  plannedTitle?: string
  recipes: readonly Recipe[]
  onSave: (instead: { recipeId?: string; title: string }) => void
  onClose: () => void
}
export { SomethingElseSheet } from './SomethingElseSheet'

export interface PastWeekViewProps {
  /** stage 'past' (or a noRecord placeholder). */
  week: BoardWeek
  todayKey: DateKey
  locale: string
  recipes: ReadonlyMap<string, Recipe>
  leftovers: ReadonlyMap<string, Leftover>
  batches: readonly CookedBatch[]
  /** Nutrition context (nutrition spec §7): set when nutrition is on, then the week's score and checks show at the top, read-only. */
  balance?: BalanceInput
  onOpenRecipe: (recipeId: string) => void
  onToast: ShowToast
}
export { PastWeekView } from './PastWeekView'

export interface WeekReviewCardProps {
  /** Last week; render only when needsReview(lastWeek.plan, todayKey). */
  week: BoardWeek
  /** "Change or add leftovers": the board opens last week. */
  onFix: () => void
  onToast: ShowToast
}
export { WeekReviewCard } from './WeekReviewCard'

export { RecipeHistory } from './RecipeHistory'
export { ClearHistory } from './ClearHistory'
export { historyEn, historyDe } from './i18n'
import './history.css'
