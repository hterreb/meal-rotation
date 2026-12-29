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
  /** Storage traits (leftovers spec §5, §6). Unset = unknown. */
  freezable?: 'yes' | 'no' | 'unknown'
  keepsAtRoomTemp?: boolean
  roomTempDays?: number
  containsCookedRice?: boolean
  storageNote?: string
  /** Nutrition of one serving as the recipe's own page states it (nutrition spec §4, source 2). */
  statedNutrition?: NutritionValues
  /** Values the user typed in (source 1). Each one overrides the other sources for that value only. */
  userNutrition?: Partial<NutritionValues>
}

// ---------- nutrition (nutrition spec §11) ----------

/** Food group of a catalog item. Potatoes are 'other' (they do not count towards 5 A Day). */
export const FOOD_GROUPS = ['vegetable', 'fruit', 'pulse', 'fish', 'oilyFish', 'meat', 'processedMeat', 'wholegrain', 'other'] as const
export type FoodGroup = (typeof FOOD_GROUPS)[number]

export const COMPOSITION_TABLES = ['cofid', 'bls', 'usda'] as const
export type CompositionTable = (typeof COMPOSITION_TABLES)[number]

/** Values of one serving. Grams, except energyKcal. */
export interface NutritionValues {
  energyKcal: number
  fat: number
  saturates: number
  carbohydrate?: number
  sugars: number
  fibre?: number
  protein?: number
  salt: number
  /** Cooked weight of one serving, grams. The per-100 g levels need it. */
  servingWeight?: number
}

/** Why a line counted the way it did; listed under the table on the recipe screen (§4, §12). */
export interface NutritionNote {
  lineId: string
  /** assumed: no amount, a default was used (grams set). notCounted: "to taste" and the like. noWeight: matched, but no gram weight known. unmatched: no catalog item. */
  kind: 'assumed' | 'notCounted' | 'noWeight' | 'unmatched'
  grams?: number
}

/** Computed, never stored: per serving, from the best source per value (user > recipe > calculated). Group grams always come from the calculation. */
export interface NutritionFacts extends NutritionValues {
  recipeId: string
  vegetableGrams: number
  meatGrams: number
  fishGrams: number
  pulseGrams: number
  wholegrainGrams: number
  /** The highest-ranked source that gave any value. */
  origin: 'calculated' | 'recipe' | 'user'
  /** 0..1, share of the ingredient weight that was matched to table values. */
  coverage: number
  assumptions: NutritionNote[]
  /** Stated and calculated energy differ by more than 25% (§12). */
  calculationDiffers?: boolean
  /** Calculated energy above 1,500 kcal per serving: check the servings (§12). */
  checkServings?: boolean
}

export const BALANCE_CHECKS = ['vegetables', 'fish', 'pulses', 'meat', 'wholegrain', 'variety'] as const
export type BalanceCheck = (typeof BALANCE_CHECKS)[number]

export interface NutritionSettings {
  /** Opt-in (§9): everything nutrition is hidden while false. */
  enabled: boolean
  showCaloriesOnCards: boolean
  /** Hides calorie numbers everywhere; labels stay. */
  hideCalories: boolean
  balancedOrder: boolean
  checksOff: BalanceCheck[]
  /** Unset = follow the language: de -> bls, else cofid. USDA fills gaps in either. */
  table?: CompositionTable
}

export const DEFAULT_NUTRITION_SETTINGS: NutritionSettings = {
  enabled: false,
  showCaloriesOnCards: false,
  hideCalories: false,
  balancedOrder: false, // off: the household turns it on, when nutrition is switched on or later (owner's decision 21 December 2026, expert review Q13)
  checksOff: [],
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
  /** Section heading the line sits under ("For the sauce"). Headings are not stored as lines. */
  group?: string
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
  /** Recipes served out of turn: each skips its next turn, then leaves the list (weeks spec §5). */
  servedOutOfTurn?: string[]
}

export type TimeBudget = 'quick' | 'normal' | 'slow'

/** Default time budget per weekday when no DayProfile row exists (spec §7): Mon-Thu quick, Fri normal, Sat-Sun slow. */
export const DEFAULT_TIME_BUDGETS: Record<Weekday, TimeBudget> = { 1: 'quick', 2: 'quick', 3: 'quick', 4: 'quick', 5: 'normal', 6: 'slow', 7: 'slow' }

export interface DayProfile {
  weekday: Weekday
  timeBudget: TimeBudget
}

/** 'notCooked' and 'other' only occur in the current or a past week (weeks spec §7). */
export type DayStatus = 'planned' | 'skipped' | 'cooked' | 'notCooked' | 'other'

// A day's kind is derived, not stored: leftoverId set = leftover day (it has no recipeId); recipeId set = recipe day; neither = free.
export interface PlannedDay {
  weekday: Weekday
  recipeId?: string
  status: DayStatus
  leftoverId?: string
  portionsPlanned?: number
  /** Cook a recipe day double or triple; the shopping list scales by it. */
  batchMultiplier?: 2 | 3
  /** Set when a leftover day is ticked: the portions the tick took off the leftover. Undo gives back exactly these. */
  portionsTaken?: number
  /** Computed only, never stored. 'forecast' = filled from the rotation; 'fixed' = a stored day of an upcoming week. */
  origin?: 'forecast' | 'fixed'
  /** Computed only, never stored. A forecast day that balanced order moved ahead of its list order (nutrition spec §8): "Moved ahead to balance the week". */
  balanced?: true
  /** Status 'other': what was cooked instead (a recipe from the library, or a typed name). */
  cookedInstead?: { recipeId?: string; title: string }
  /** The recipe's title when the week ended or the recipe was deleted (history keeps it). */
  titleAtTheTime?: string
}

export type WeekStage = 'upcoming' | 'current' | 'past'

export interface WeekPlan {
  weekStart: string
  days: PlannedDay[]
  /** The days as first proposed from the rotation. closeWeek compares the final plan against it. */
  proposal?: PlannedDay[]
  /** True once closeWeek has advanced the rotation pointers for this week. */
  closed?: boolean
  /** Legacy rows: set by the Dexie v5 upgrade. An upcoming row holds the fixed days only. */
  stage?: WeekStage
  /** Set by the week review or any outcome edit of that week. */
  reviewedOn?: DateKey
  /** The week was never current (app not opened): it did not advance the rotation. */
  noRecord?: boolean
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
  /** A typed line that is also a planned one (origin 'manual'): the typed part of `amounts`. */
  typed?: { quantity?: number; unit?: string }[]
}

export interface ShoppingList {
  weekStart: string
  /** epoch ms, unset until sent to Bring! */
  exportedAt?: number
  lines: ShoppingListLine[]
  /** Removed auto lines: key -> recipes that needed it at removal. Stays off the list unless a new recipe needs it. */
  removed?: Record<string, string[]>
  /** For each `removed` key: the first day the list did not cover then. A need in a week from that day on is new. */
  removedUntil?: Record<string, string>
  /** 2 = this list covers weekStart and the week after it. Unset = 1. */
  weeks?: number
}

/** Single-row app settings (key is always SETTINGS_ID). */
export interface Settings {
  id: typeof SETTINGS_ID
  /** undefined = follow the browser language. */
  language?: 'en' | 'de'
  /** Day the plan is made, ISO weekday. Default Saturday (spec §4). */
  planningDay: Weekday
  suggestionsOn: boolean
  /** Weeks the "Shop" sheet starts with on the current week. Default 2. */
  shopWeeks: 1 | 2 | 3 | 4
  onboardingDone: boolean
  /** Fridge limit in days (leftovers spec §6): 2 UK, 3 DE/CH, 4 US. */
  fridgeDays: 2 | 3 | 4
  leftoversIntroSeen: boolean
  /** Nutrition labels and a balanced week (nutrition spec §11). Replace the whole object on update. */
  nutrition: NutritionSettings
  /** epoch ms of the last saved backup. Unset = never. */
  lastBackupAt?: number
  /** The "… every Wednesday?" hint on the week board was closed. */
  rotationHintOff?: boolean
  /** Saving a recipe asks the AI (unknown ingredients, missing tags). Unset = on, but the notice was not shown yet: nothing is sent before it. */
  aiOnSave?: boolean
}

export const SETTINGS_ID = 'app'

export const DEFAULT_SETTINGS: Omit<Settings, 'id'> = {
  language: undefined,
  planningDay: 6,
  suggestionsOn: true,
  shopWeeks: 2,
  onboardingDone: false,
  fridgeDays: 3, // Normal (legal review, 19 December 2026)
  leftoversIntroSeen: false,
  nutrition: DEFAULT_NUTRITION_SETTINGS,
}

/** A remembered ingredient-link correction (spec §6, §7). `key` is the normalised ingredient text; `itemId` null means "not a grocery item". */
export interface LinkOverride {
  key: string
  itemId: string | null
  updatedAt: number
}

/** 'YYYY-MM-DD', local calendar date. */
export type DateKey = string
export type Place = 'fridge' | 'freezer' | 'kitchen'

/** One cooking session of one recipe (leftovers spec §11). */
export interface CookedBatch {
  id: string
  recipeId?: string
  title: string
  cookedOn: DateKey
  portionsCooked: number
  weekStart?: string
  weekday?: Weekday
}

/** The portions of a batch in one place. Title and recipeId are copied so a deleted recipe leaves it intact (§12). A closed leftover (eaten to 0, or thrown away) stays as a row with closedAt, so that undoing a done day can bring it back. */
export interface Leftover {
  id: string
  batchId: string
  recipeId?: string
  title: string
  place: Place
  portionsLeft: number
  cookedOn: DateKey
  storedOn: DateKey
  thawedOn?: DateKey
  frozenOn?: DateKey
  /** Unset in the freezer. */
  eatBy?: DateKey
  /** The limit the rules gave; suggestions and planning always use this, never a later user date. */
  guidanceEatBy?: DateKey
  eatByOrigin: 'guidance' | 'recipe' | 'user'
  /** Set when the rice rule gave guidanceEatBy, so the limit text names the right rule (Relaxed rice and Normal fridge both give 3 days). */
  rice?: true
  /** In the freezer: the profile's best-within months when it went in. Unset on rows frozen before 20 December 2026 (3 months then). */
  freezerBestMonths?: number
  /** epoch ms. Set = closed; every list shows open leftovers only. */
  closedAt?: number
  /** Why it was closed: eaten to 0, or thrown away. Undoing a done day reopens only an eaten one. */
  closedBy?: 'eaten' | 'thrown'
  /** What logging stored. Undoing the "Any left over?" log removes the row only while it still matches. */
  loggedAs?: { portions: number; place: Place }
}
