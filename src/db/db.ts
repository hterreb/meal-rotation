import Dexie, { type EntityTable } from 'dexie'
import type {
  DayProfile,
  IngredientLine,
  Item,
  PantryItem,
  PantryScan,
  Recipe,
  RotationSlot,
  ShoppingList,
  Settings,
  SuggestionFeedback,
  WeekPlan,
} from './types'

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
