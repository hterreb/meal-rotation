// Recipe persistence: a recipe and its IngredientLines are written together, and deleting a recipe
// also removes it from the rotation and from the plans that are still ahead.
import { db } from './db'
import { placeInCurrentWeek } from './week'
import { addRecipe, addDays, removeRecipe, toDateKey, WEEKDAYS } from '../domain/rotation'
import type { IngredientLine, Recipe, RotationSlot, ShoppingList, Weekday, WeekPlan } from './types'

/** Insert or replace a recipe and all its lines in one transaction. */
export async function saveRecipe(recipe: Recipe, lines: IngredientLine[]): Promise<void> {
  await db.transaction('rw', db.recipes, db.ingredientLines, async () => {
    await db.recipes.put(recipe)
    await db.ingredientLines.where('recipeId').equals(recipe.id).delete()
    await db.ingredientLines.bulkPut(lines.map((l) => ({ ...l, recipeId: recipe.id })))
  })
}

/** Slots without the recipe (every weekday). Returns the same array contents when nothing changes. */
export function slotsWithoutRecipe(slots: readonly RotationSlot[], recipeId: string): RotationSlot[] {
  return WEEKDAYS.reduce((acc, w) => removeRecipe(acc, w, recipeId), [...slots])
}

/** Plans that are not over yet (their week ends today or later), with the recipe cleared from their days. A skipped day stays skipped. */
export function plansWithoutRecipe(plans: readonly WeekPlan[], recipeId: string, today: string): WeekPlan[] {
  return plans
    .filter((p) => addDays(p.weekStart, 6) >= today && p.days.some((d) => d.recipeId === recipeId))
    .map((p) => ({
      ...p,
      days: p.days.map((d) => (d.recipeId === recipeId ? { weekday: d.weekday, status: d.status } : d)),
    }))
}

/** Shopping lists without the recipe: its id leaves every line, and an auto line that came only from it goes. Typed lines stay. */
export function listsWithoutRecipe(lists: readonly ShoppingList[], recipeId: string): ShoppingList[] {
  return lists
    .filter((l) => l.lines.some((x) => x.recipeIds.includes(recipeId)))
    .map((l) => ({
      ...l,
      lines: l.lines
        .map((x) => (x.recipeIds.includes(recipeId) ? { ...x, recipeIds: x.recipeIds.filter((id) => id !== recipeId) } : x))
        .filter((x, i) => !(l.lines[i].recipeIds.includes(recipeId) && x.recipeIds.length === 0 && x.origin === 'auto')),
    }))
}

export async function deleteRecipe(recipeId: string, today = toDateKey(new Date())): Promise<void> {
  await db.transaction('rw', [db.recipes, db.ingredientLines, db.rotationSlots, db.weekPlans, db.shoppingLists], async () => {
    await db.recipes.delete(recipeId)
    await db.ingredientLines.where('recipeId').equals(recipeId).delete()
    const slots = await db.rotationSlots.toArray()
    const next = slotsWithoutRecipe(slots, recipeId)
    const changed = next.filter((s, i) => JSON.stringify(s) !== JSON.stringify(slots[i]))
    if (changed.length) await db.rotationSlots.bulkPut(changed)
    const plans = plansWithoutRecipe(await db.weekPlans.toArray(), recipeId, today)
    if (plans.length) await db.weekPlans.bulkPut(plans)
    const lists = listsWithoutRecipe(await db.shoppingLists.toArray(), recipeId)
    if (lists.length) await db.shoppingLists.bulkPut(lists)
  })
}

/** Put the recipe on a weekday's rotation slot, or take it off. */
export async function setRecipeOnWeekday(recipeId: string, weekday: Weekday, on: boolean): Promise<void> {
  await db.transaction('rw', db.rotationSlots, db.weekPlans, async () => {
    const slots = await db.rotationSlots.toArray()
    const next = on ? addRecipe(slots, weekday, recipeId) : removeRecipe(slots, weekday, recipeId)
    const slot = next.find((s) => s.weekday === weekday)
    if (slot) await db.rotationSlots.put(slot)
    if (on) await placeInCurrentWeek(recipeId, weekday)
  })
}
