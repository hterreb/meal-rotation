// Types for every object in spec §10. Field names follow the spec.
// IDs are strings (crypto.randomUUID()) so records stay portable if sync arrives later.
// Dates: weekStart is a local calendar date 'YYYY-MM-DD'; timestamps are epoch ms.

/** ISO weekday: 1 = Monday ... 7 = Sunday. Week start for display is a locale concern, not stored. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export type SourceType = 'url' | 'picture' | 'manual'
export type Effort = 'quick' | 'normal' | 'slow'

/** The main appliance a recipe is cooked with. */
export const DEVICES = ['stove', 'oven', 'airFryer', 'slowCooker', 'pressureCooker', 'grill', 'noCook'] as const
export type Device = (typeof DEVICES)[number]

export interface RecipeTags {
  dishType?: string
  mainIngredient?: string
  cuisine?: string
  effort?: Effort
  device?: Device
}

export interface Recipe {
  id: string
  title: string
  /** Picture bytes stay on the device (IndexedDB holds Blobs). */
  image?: Blob
  servings?: number
  steps: string[]
  /** Minutes. */
  totalTime?: number
  sourceUrl?: string
  sourceType: SourceType
  tags: RecipeTags
}

export interface IngredientLine {
  id: string
  recipeId: string
  /** Always kept, even when the line is matched to an Item. */
  rawText: string
  quantity?: number
  unit?: string
  /** Parsed item name (parseIngredientLine), the text matched against the catalog. */
  itemText?: string
  itemId?: string
  /** 0..1 */
  matchConfidence?: number
  note?: string
}

export interface Item {
  id: string
  name: string
  aisle: string
  synonyms: string[]
}

export interface RotationSlot {
  id: string
  weekday: Weekday
  /** Ordered favourites served in turn. */
  recipeIds: string[]
  /** Index into recipeIds of the next recipe to serve. */
  nextIndex: number
}

export type TimeBudget = 'quick' | 'normal' | 'slow'

/** Default time budget per weekday when no DayProfile row exists (spec §7): Mon-Thu quick, Fri normal, Sat-Sun slow. */
export const DEFAULT_TIME_BUDGETS: Record<Weekday, TimeBudget> = { 1: 'quick', 2: 'quick', 3: 'quick', 4: 'quick', 5: 'normal', 6: 'slow', 7: 'slow' }

export interface DayProfile {
  weekday: Weekday
  timeBudget: TimeBudget
}

export type DayStatus = 'planned' | 'skipped' | 'cooked'

export interface PlannedDay {
  weekday: Weekday
  recipeId?: string
  status: DayStatus
}

export interface WeekPlan {
  weekStart: string
  days: PlannedDay[]
  /** The days as first proposed from the rotation. closeWeek compares the final plan against it. */
  proposal?: PlannedDay[]
  /** True once closeWeek has advanced the rotation pointers for this week. */
  closed?: boolean
}

export type SuggestionOutcome = 'accepted' | 'dismissed' | 'replaced' | 'skipped' | 'swapped'

export interface SuggestionFeedback {
  id: string
  weekStart: string
  weekday: Weekday
  recipeId: string
  outcome: SuggestionOutcome
}

export type PantryState = 'in stock' | 'out'
export type PantrySource = 'staple' | 'manual' | 'scan'

export interface PantryItem {
  itemId: string
  state: PantryState
  isStaple: boolean
  source: PantrySource
  updatedAt: number
}

export interface PantryScanFind {
  itemId: string
  /** 0..1 */
  confidence: number
  confirmed: boolean
}

/** Photos are not stored, only the result. */
export interface PantryScan {
  id: string
  scannedAt: number
  photoCount: number
  finds: PantryScanFind[]
}

export type ListLineOrigin = 'auto' | 'manual'

export interface ShoppingListLine {
  /** Stable per list: the item id, `raw:` plus text for an unmatched auto line, `manual:` plus a uuid for a typed line. */
  key: string
  /** Unset for a line that matched no catalog item. */
  itemId?: string
  /** Shown as written when there is no itemId. */
  text?: string
  /** Merged amounts; incompatible units sit side by side. */
  amounts: { quantity?: number; unit?: string }[]
  recipeIds: string[]
  checked: boolean
  origin: ListLineOrigin
}

export interface ShoppingList {
  weekStart: string
  /** epoch ms, unset until sent to Bring! */
  exportedAt?: number
  lines: ShoppingListLine[]
  /** Removed auto lines: key -> recipes that needed it at removal. Stays off the list unless a new recipe needs it. */
  removed?: Record<string, string[]>
}

/** Single-row app settings (key is always SETTINGS_ID). */
export interface Settings {
  id: typeof SETTINGS_ID
  /** undefined = follow the browser language. */
  language?: 'en' | 'de'
  /** Day the plan is made, ISO weekday. Default Saturday (spec §4). */
  planningDay: Weekday
  suggestionsOn: boolean
  onboardingDone: boolean
}

export const SETTINGS_ID = 'app'

export const DEFAULT_SETTINGS: Omit<Settings, 'id'> = {
  language: undefined,
  planningDay: 6,
  suggestionsOn: true,
  onboardingDone: false,
}

/** A remembered ingredient-link correction (spec §6, §7). `key` is the normalised ingredient text; `itemId` null means "not a grocery item". */
export interface LinkOverride {
  key: string
  itemId: string | null
  updatedAt: number
}
