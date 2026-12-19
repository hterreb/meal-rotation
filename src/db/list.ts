// Shopping list persistence (spec §6): build or refresh the week's list from the plan, recipes and pantry,
// keep typed lines and ticks across refreshes, and mark the shop done.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { markBought, setItemState } from './pantry'
import { CATALOG } from '../domain/catalog'
import { addDays, weekStartFor } from '../domain/rotation'
import { fixWeek, loadWeek } from './week'
import { matchIngredient } from '../domain/match'
import {
  buildShoppingList,
  pantryCheckItems,
  toBringLines,
  type ListLine,
  type PantryCheckItem,
  type PlannedRecipe,
} from '../domain/shoppingList'
import type { Lang } from '../domain/units'
import type { Item, ShoppingList, ShoppingListLine } from './types'

const currentWeekStart = () => weekStartFor(new Date(), typeof navigator === 'undefined' ? 'en' : navigator.language)

/** After the current week and not stored as a current or past week. */
async function isUpcoming(weekStart: string): Promise<boolean> {
  const stored = await db.weekPlans.get(weekStart)
  return weekStart > currentWeekStart() && (!stored || stored.stage === 'upcoming')
}

/** The weeks a list covers, first week first. */
const coveredWeeks = (weekStart: string, weeks = 1): string[] => Array.from({ length: weeks }, (_, i) => addDays(weekStart, 7 * i))

/** Planned recipe days only (skipped, cooked and leftover days are left out). A recipe planned on two days appears twice. An upcoming week uses its computed days (forecast and fixed). */
export async function plannedRecipesFor(weekStart: string): Promise<PlannedRecipe[]> {
  const plan = (await isUpcoming(weekStart)) ? (await loadWeek(weekStart)).plan : await db.weekPlans.get(weekStart)
  if (!plan) return []
  const days = plan.days.filter((d) => d.status === 'planned' && d.recipeId)
  const out: PlannedRecipe[] = []
  for (const d of days) {
    const recipeId = d.recipeId as string
    const recipe = await db.recipes.get(recipeId)
    if (!recipe) continue
    const lines = await db.ingredientLines.where('recipeId').equals(recipeId).toArray()
    // A recipe without servings cannot scale, so a batch multiplier changes nothing for it.
    out.push({ recipeId, baseServings: recipe.servings, servings: recipe.servings && d.batchMultiplier ? recipe.servings * d.batchMultiplier : undefined, lines })
  }
  return out
}

/** The planned recipes of n weeks. Weeks that began before the current week are over: their unticked dinners are not shopped for. */
async function plannedRecipesOf(weekStart: string, weeks: number): Promise<PlannedRecipe[]> {
  const now = currentWeekStart()
  const covered = coveredWeeks(weekStart, weeks).filter((w) => w >= now || weeks === 1)
  return (await Promise.all(covered.map(plannedRecipesFor))).flat()
}

/** The ingredients of n weeks that match pantry items ("Still got these?"). */
export async function loadPantryCheck(weekStart: string, weeks = 1): Promise<PantryCheckItem[]> {
  const [planned, pantry, extraItems] = await Promise.all([
    plannedRecipesOf(weekStart, weeks),
    db.pantryItems.toArray(),
    db.items.toArray(),
  ])
  return pantryCheckItems(planned, pantry, { extraItems })
}

/** Pure merge: fresh auto lines replace the old auto lines (their ticks carry over); typed lines stay as they are. */
export function mergeLines(
  existing: readonly ShoppingListLine[],
  built: readonly ListLine[],
  removed: Readonly<Record<string, string[]>> = {},
): ShoppingListLine[] {
  const checked = new Map(existing.filter((l) => l.origin === 'auto').map((l) => [l.key, l.checked]))
  // A removed line stays out unless a recipe that was not there at removal needs it now.
  const wanted = built.filter((l) => !removed[l.key] || l.recipeIds.some((r) => !removed[l.key].includes(r)))
  const auto: ShoppingListLine[] = wanted.map((l) => ({
    key: l.key,
    itemId: l.itemId,
    text: l.itemId ? undefined : l.names.en,
    amounts: l.amounts,
    recipeIds: l.recipeIds,
    checked: checked.get(l.key) ?? false,
    origin: 'auto',
  }))
  const manual = existing.filter((l) => l.origin === 'manual')
  return [...auto, ...manual]
}

/** Build or refresh the list for a week, or for it and the weeks after it (`weeks`; a stored multi-week list keeps its span). Keeps typed lines, ticks and exportedAt. */
export async function refreshShoppingList(weekStart: string, weeks?: number): Promise<ShoppingList> {
  const stored = await db.shoppingLists.get(weekStart)
  const span = weeks ?? stored?.weeks ?? 1
  const [planned, pantry, extraItems] = await Promise.all([
    plannedRecipesOf(weekStart, span),
    db.pantryItems.toArray(),
    db.items.toArray(),
  ])
  const built = buildShoppingList(planned, pantry, { extraItems })
  // Read the saved list inside the write transaction, so a tick made while the plan was loading is not lost.
  return db.transaction('rw', db.shoppingLists, async () => {
    const existing = await db.shoppingLists.get(weekStart)
    const list: ShoppingList = {
      weekStart,
      exportedAt: existing?.exportedAt,
      ...(span >= 2 ? { weeks: span } : {}),
      lines: mergeLines(existing?.lines ?? [], built, existing?.removed),
      ...(existing?.removed ? { removed: existing.removed } : {}),
    }
    await db.shoppingLists.put(list)
    return list
  })
}

async function mutate(weekStart: string, fn: (lines: ShoppingListLine[]) => ShoppingListLine[]): Promise<void> {
  await db.transaction('rw', db.shoppingLists, async () => {
    const list = (await db.shoppingLists.get(weekStart)) ?? { weekStart, lines: [] }
    await db.shoppingLists.put({ ...list, lines: fn(list.lines) })
  })
}

/** Add a typed line. The text is matched to a catalog item when it can be, so it lands in the right aisle. */
export async function addManualLine(weekStart: string, text: string): Promise<void> {
  const clean = text.trim()
  if (!clean) return
  const { itemId } = matchIngredient(clean)
  await mutate(weekStart, (lines) => {
    if (itemId && lines.some((l) => l.itemId === itemId)) return lines
    return [
      ...lines,
      {
        key: `manual:${crypto.randomUUID()}`,
        itemId,
        text: itemId ? undefined : clean,
        amounts: [],
        recipeIds: [],
        checked: false,
        origin: 'manual',
      },
    ]
  })
}

export async function removeLine(weekStart: string, key: string): Promise<void> {
  await db.transaction('rw', db.shoppingLists, async () => {
    const list = await db.shoppingLists.get(weekStart)
    if (!list) return
    const gone = list.lines.find((l) => l.key === key)
    const removed = gone?.origin === 'auto' ? { ...list.removed, [key]: gone.recipeIds } : list.removed
    await db.shoppingLists.put({ ...list, lines: list.lines.filter((l) => l.key !== key), ...(removed ? { removed } : {}) })
  })
}

export async function setLineChecked(weekStart: string, key: string, checked: boolean): Promise<void> {
  await mutate(weekStart, (lines) => lines.map((l) => (l.key === key ? { ...l, checked } : l)))
}

/** The shop is done: ticked items (or, with `all`, every line) are in stock again and leave the list. Returns how many lines were cleared. */
export async function markShopDone(weekStart: string, all = false): Promise<number> {
  const list = await db.shoppingLists.get(weekStart)
  if (!list) return 0
  const bought = list.lines.filter((l) => all || l.checked)
  const itemIds = [...new Set(bought.flatMap((l) => (l.itemId ? [l.itemId] : [])))]
  if (itemIds.length) await markBought(itemIds)
  await db.shoppingLists.put({ ...list, lines: list.lines.filter((l) => !bought.includes(l)) })
  return bought.length
}

export async function markExported(weekStart: string): Promise<void> {
  const list = await db.shoppingLists.get(weekStart)
  if (list) await db.shoppingLists.put({ ...list, exportedAt: Date.now() })
}

/** Pantry check answers: "no" marks the item out, so it lands on the list. Anything else stays as it is. */
export async function applyPantryAnswers(weekStart: string, outItemIds: readonly string[], weeks = 1): Promise<void> {
  for (const id of outItemIds) await setItemState(id, 'out')
  await buildList(weekStart, weeks)
}

/** Building a list fixes its upcoming weeks, so the plan cannot shift under food already bought. The current week needs no fixing. */
export async function buildList(weekStart: string, weeks = 1): Promise<ShoppingList> {
  for (const w of coveredWeeks(weekStart, weeks)) if (await isUpcoming(w)) await fixWeek(w)
  return refreshShoppingList(weekStart, weeks)
}

// ---- Display helpers ----

const CATALOG_BY_ID = new Map(CATALOG.map((c) => [c.id, c]))

/** Stored line to the shape the aisle grouping works on. */
export function toListLines(lines: readonly ShoppingListLine[], extraItems: readonly Item[] = []): ListLine[] {
  const extra = new Map(extraItems.map((i) => [i.id, i]))
  return lines.map((l) => {
    const c = l.itemId ? CATALOG_BY_ID.get(l.itemId) : undefined
    const e = l.itemId ? extra.get(l.itemId) : undefined
    const names = c ? c.name : e ? { en: e.name, de: e.name } : { en: l.text ?? '', de: l.text ?? '' }
    return {
      key: l.key,
      itemId: l.itemId,
      names,
      aisle: c?.aisle ?? e?.aisle ?? 'other',
      amounts: l.amounts,
      recipeIds: l.recipeIds,
    }
  })
}

/** Lines still to buy as Bring! strings, or as plain text for copying. */
export function openBringLines(lines: readonly ShoppingListLine[], extraItems: readonly Item[], lang: Lang): string[] {
  return toBringLines(toListLines(lines.filter((l) => !l.checked), extraItems), lang)
}

/** The week whose list the List tab shows: an earlier multi-week list that still covers the current week, while this week has no list of its own. */
export async function listWeekToShow(current: string): Promise<string> {
  const lists = await db.shoppingLists.toArray()
  if (lists.find((l) => l.weekStart === current)?.lines.length) return current
  const covering = lists.filter((l) => l.weekStart < current && addDays(l.weekStart, 7 * (l.weeks ?? 1)) > current)
  return covering.sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0]?.weekStart ?? current
}

/** Live list for a week; undefined while loading. */
export function useShoppingList(weekStart: string): ShoppingList | undefined {
  return useLiveQuery(async () => (await db.shoppingLists.get(weekStart)) ?? { weekStart, lines: [] }, [weekStart])
}
