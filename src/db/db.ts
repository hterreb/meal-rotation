import Dexie, { type EntityTable } from 'dexie'
import type {
  CookedBatch,
  DayProfile,
  IngredientLine,
  Item,
  Leftover,
  LinkOverride,
  PantryItem,
  PantryScan,
  Recipe,
  RotationSlot,
  ShoppingList,
  Settings,
  SuggestionFeedback,
  WeekPlan,
} from './types'

/** The app cannot read or write its data; the crash screen then says so. */
export class StorageError extends Error {
  constructor(cause: unknown) {
    super('Storage failed', { cause })
    this.name = 'StorageError'
  }
}

/** The v5 upgrade of one week row. A restore of an older backup file uses it too. */
export function setWeekStage(p: WeekPlan): void {
  p.stage = p.closed ? 'past' : p.proposal ? 'current' : 'upcoming'
}

export class MealRotationDB extends Dexie {
  recipes!: EntityTable<Recipe, 'id'>
  ingredientLines!: EntityTable<IngredientLine, 'id'>
  items!: EntityTable<Item, 'id'>
  rotationSlots!: EntityTable<RotationSlot, 'id'>
  dayProfiles!: EntityTable<DayProfile, 'weekday'>
  weekPlans!: EntityTable<WeekPlan, 'weekStart'>
  suggestionFeedback!: EntityTable<SuggestionFeedback, 'id'>
  pantryItems!: EntityTable<PantryItem, 'itemId'>
  pantryScans!: EntityTable<PantryScan, 'id'>
  shoppingLists!: EntityTable<ShoppingList, 'weekStart'>
  settings!: EntityTable<Settings, 'id'>
  linkOverrides!: EntityTable<LinkOverride, 'key'>
  cookedBatches!: EntityTable<CookedBatch, 'id'>
  leftovers!: EntityTable<Leftover, 'id'>

  // Legacy name kept on purpose: renaming the product must not orphan local data.
  constructor(name = 'meal-rotation') {
    super(name)
    // Only indexed fields are listed; the first name is the primary key.
    this.version(1).stores({
      recipes: 'id, title, sourceType',
      ingredientLines: 'id, recipeId, itemId',
      items: 'id, name, aisle',
      rotationSlots: 'id, &weekday',
      dayProfiles: 'weekday',
      weekPlans: 'weekStart',
      suggestionFeedback: 'id, weekStart, recipeId',
      pantryItems: 'itemId, state',
      pantryScans: 'id, scannedAt',
      shoppingLists: 'weekStart',
    })
    // v2: single-row settings table. Existing tables are unchanged.
    this.version(2).stores({ settings: 'id' })
    // v3: remembered ingredient-link corrections, keyed by normalised ingredient text.
    this.version(3).stores({ linkOverrides: 'key' })
    // v4: leftovers and meal prep. Existing tables are unchanged.
    this.version(4).stores({ cookedBatches: 'id, recipeId, cookedOn', leftovers: 'id, batchId, place, recipeId' })
    // v5: weeks ahead and history. No new table; weekPlans rows get a stage (closed = past, proposal = current, else upcoming).
    this.version(5).stores({}).upgrade((tx) =>
      tx.table('weekPlans').toCollection().modify(setWeekStage),
    )
  }
}

export const db = new MealRotationDB()

/** Ask the browser not to evict our data. Call once on start. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  try {
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
