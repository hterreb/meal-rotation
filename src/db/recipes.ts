// Recipe persistence: a recipe and its IngredientLines are written together, and deleting a recipe
// also removes it from the rotation and from the plans that are still ahead.
import { db } from './db'
import { linkLine, loadOverrides } from './links'
import { ensureWeek, placeInCurrentWeek } from './week'
import { addRecipe, addDays, firstWeekday, removeRecipe, toDateKey, WEEKDAYS } from '../domain/rotation'
import { parseIngredientLine } from '../domain/ingredients'
import { STARTERS } from '../domain/starters'
import type { IngredientLine, NutritionValues, Recipe, RotationSlot, ShoppingList, Weekday, WeekPlan } from './types'

/** Optional fields the editor can clear. Every other stored field it does not send is kept. */
const CLEARABLE = ['image', 'servings', 'totalTime', 'sourceUrl'] as const

/** Insert or update a recipe and replace all its lines, in one transaction. */
export async function saveRecipe(recipe: Recipe, lines: IngredientLine[]): Promise<void> {
  await db.transaction('rw', db.recipes, db.ingredientLines, async () => {
    const old = await db.recipes.get(recipe.id)
    for (const k of CLEARABLE) delete old?.[k]
    await db.recipes.put({ ...old, ...recipe })
    await db.ingredientLines.where('recipeId').equals(recipe.id).delete()
    await db.ingredientLines.bulkPut(lines.map((l) => ({ ...l, recipeId: recipe.id })))
  })
}

export type RecipeStorage = Pick<Recipe, 'freezable' | 'keepsAtRoomTemp' | 'roomTempDays' | 'containsCookedRice'>

/** The recipe with storage traits applied. A key whose value is undefined is removed (unset = auto / not sure). */
export function withStorage(recipe: Recipe, partial: Partial<RecipeStorage>): Recipe {
  const next: Recipe = { ...recipe, ...partial }
  for (const k of Object.keys(partial) as (keyof RecipeStorage)[]) if (partial[k] === undefined) delete next[k]
  return next
}

/** Change the storage traits of one recipe (freezes well, room temperature, cooked rice). */
export async function updateRecipeStorage(id: string, partial: Partial<RecipeStorage>): Promise<void> {
  await db.transaction('rw', db.recipes, async () => {
    const r = await db.recipes.get(id)
    if (r) await db.recipes.put(withStorage(r, partial))
  })
}

const USER_NUTRITION_KEYS = ['energyKcal', 'fat', 'saturates', 'carbohydrate', 'sugars', 'fibre', 'protein', 'salt', 'servingWeight'] as const

/** Keep only finite numbers of 0 or more, for known keys. Empty result = undefined (nothing corrected). Nutrition spec §4 "Editable". */
export function cleanUserNutrition(values: Partial<Record<keyof NutritionValues, number | undefined>> | undefined): Partial<NutritionValues> | undefined {
  const out: Partial<NutritionValues> = {}
  for (const k of USER_NUTRITION_KEYS) {
    const v = values?.[k]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}

/** Store the user's corrected values of one recipe. Undefined or empty goes back to the estimate (the field is removed). */
export async function setUserNutrition(id: string, values: Partial<Record<keyof NutritionValues, number | undefined>> | undefined): Promise<void> {
  const clean = cleanUserNutrition(values)
  await db.transaction('rw', db.recipes, async () => {
    const r = await db.recipes.get(id)
    if (!r) return
    const { userNutrition: _old, ...rest } = r
    await db.recipes.put(clean ? { ...rest, userNutrition: clean } : rest)
  })
}

/** Slots without the recipe (every weekday). Returns the same array contents when nothing changes. */
export function slotsWithoutRecipe(slots: readonly RotationSlot[], recipeId: string): RotationSlot[] {
  return WEEKDAYS.reduce((acc, w) => removeRecipe(acc, w, recipeId), [...slots])
}

/**
 * The plans that hold the recipe, changed for its deletion (weeks spec §11). A day before today keeps its recipeId and gets titleAtTheTime, so history
 * stays readable. From today on, the recipe leaves the day (a skipped day stays skipped). On an upcoming row (week start after today) the day is dropped,
 * so it returns to the forecast; a row left with no days has `days: []` and the caller deletes it.
 */
export function plansWithoutRecipe(plans: readonly WeekPlan[], recipeId: string, today: string, title?: string, locale = 'en'): WeekPlan[] {
  const first = firstWeekday(locale)
  return plans
    .filter((p) => p.days.some((d) => d.recipeId === recipeId))
    .map((p) => {
      const upcoming = p.weekStart > today
      const days = p.days.flatMap<WeekPlan['days'][number]>((d) => {
        if (d.recipeId !== recipeId) return [d]
        // a day before today, or one already cooked or replaced, keeps the recipe and its title
        if (d.status === 'cooked' || d.status === 'other' || (!upcoming && addDays(p.weekStart, (d.weekday - first + 7) % 7) < today)) return [{ ...d, ...(title && !d.titleAtTheTime && { titleAtTheTime: title }) }]
        if (upcoming && d.status !== 'skipped') return []
        return [{ weekday: d.weekday, status: d.status }]
      })
      return { ...p, days }
    })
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

export async function deleteRecipe(recipeId: string, today = toDateKey(new Date()), locale = typeof navigator === 'undefined' ? 'en' : navigator.language): Promise<void> {
  await db.transaction('rw', [db.recipes, db.ingredientLines, db.rotationSlots, db.weekPlans, db.shoppingLists], async () => {
    const title = (await db.recipes.get(recipeId))?.title
    await db.recipes.delete(recipeId)
    await db.ingredientLines.where('recipeId').equals(recipeId).delete()
    const slots = await db.rotationSlots.toArray()
    const next = slotsWithoutRecipe(slots, recipeId)
    const changed = next.filter((s, i) => JSON.stringify(s) !== JSON.stringify(slots[i]))
    if (changed.length) await db.rotationSlots.bulkPut(changed)
    const plans = plansWithoutRecipe(await db.weekPlans.toArray(), recipeId, today, title, locale)
    await db.weekPlans.bulkPut(plans.filter((p) => p.days.length > 0))
    await db.weekPlans.bulkDelete(plans.filter((p) => p.days.length === 0).map((p) => p.weekStart))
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

/** Save the picked starter recipes in one language and put each on its weekday (onboarding, empty library). */
export async function seedStarters(keys: readonly string[], lang: 'en' | 'de'): Promise<void> {
  const overrides = await loadOverrides()
  // The week exists before the slots are filled, so a user who starts mid-week gets no dinners on the days before today.
  await ensureWeek(new Date(), typeof navigator === 'undefined' ? 'en' : navigator.language)
  await db.transaction('rw', [db.recipes, db.ingredientLines, db.rotationSlots, db.weekPlans], async () => {
    for (const s of STARTERS.filter((x) => keys.includes(x.key))) {
      const text = s[lang]
      const id = crypto.randomUUID()
      const recipe: Recipe = {
        id,
        title: text.title,
        servings: s.servings,
        totalTime: s.totalTime,
        steps: text.steps,
        sourceType: 'manual',
        tags: { dishType: text.dishType, mainIngredient: text.mainIngredient, cuisine: text.cuisine, effort: s.effort, device: s.device },
      }
      // Same local matching as a typed recipe (save.ts), without the AI pass: every starter line is in the catalog.
      const lines = text.ingredients.map((raw, i) => {
        const p = parseIngredientLine(raw)
        const m = linkLine(p.item, { unit: p.unit, note: p.note }, overrides)
        const line: IngredientLine = { id: `${id}-${String(i).padStart(3, '0')}`, recipeId: id, rawText: raw, itemText: p.item }
        if (p.quantity !== undefined) line.quantity = p.quantity
        if (p.unit) line.unit = p.unit
        if (p.note) line.note = p.note
        if (m.itemId) {
          line.itemId = m.itemId
          line.matchConfidence = m.confidence
        }
        return line
      })
      await saveRecipe(recipe, lines)
      await setRecipeOnWeekday(id, s.weekday, true)
    }
  })
}
