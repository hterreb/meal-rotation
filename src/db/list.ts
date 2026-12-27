// Shopping list persistence (spec §6): build or refresh the week's list from the plan, recipes and pantry,
// keep typed lines and ticks across refreshes, and mark the shop done.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { markBought, setItemState } from './pantry'
import { CATALOG } from '../domain/catalog'
import { addDays, toDateKey, weekStartFor } from '../domain/rotation'
import { fixWeek, loadWeek } from './week'
import { parseIngredientLine } from '../domain/ingredients'
import { matchIngredient } from '../domain/match'
import { dateOfDay } from '../domain/weeks'
import {
  buildShoppingList,
  pantryCheckItems,
  rawKey,
  toBringLines,
  type ListLine,
  type PantryCheckItem,
  type PlannedRecipe,
} from '../domain/shoppingList'
import { amountsGrew, mergeAmounts, type Amount, type Lang } from '../domain/units'
import type { Item, PantryItem, ShoppingList, ShoppingListLine } from './types'

const currentWeekStart = () => weekStartFor(new Date(), typeof navigator === 'undefined' ? 'en' : navigator.language)

/** After the current week and not stored as a current or past week. */
async function isUpcoming(weekStart: string): Promise<boolean> {
  const stored = await db.weekPlans.get(weekStart)
  return weekStart > currentWeekStart() && (!stored || stored.stage === 'upcoming')
}

/** The weeks a list covers, first week first. */
const coveredWeeks = (weekStart: string, weeks = 1): string[] => Array.from({ length: weeks }, (_, i) => addDays(weekStart, 7 * i))

/** Planned recipe days only (skipped, cooked and leftover days are left out, and in the current week the days before today). A recipe planned on two days appears twice. An upcoming week uses its computed days (forecast and fixed). */
export async function plannedRecipesFor(weekStart: string): Promise<PlannedRecipe[]> {
  const plan = (await isUpcoming(weekStart)) ? (await loadWeek(weekStart)).plan : await db.weekPlans.get(weekStart)
  if (!plan) return []
  const from = weekStart === currentWeekStart() ? toDateKey(new Date()) : ''
  const days = plan.days.filter((d) => d.status === 'planned' && d.recipeId && dateOfDay(weekStart, d.weekday) >= from)
  const out: PlannedRecipe[] = []
  for (const d of days) {
    const recipeId = d.recipeId as string
    const recipe = await db.recipes.get(recipeId)
    if (!recipe) continue
    const lines = await db.ingredientLines.where('recipeId').equals(recipeId).toArray()
    // Without a servings value a batch multiplier still scales: count the recipe as one serving.
    const base = recipe.servings || 1
    out.push({ recipeId, weekStart, baseServings: base, servings: d.batchMultiplier ? base * d.batchMultiplier : undefined, lines })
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

/** What makes two lines the same thing on the list. */
const identity = (l: { itemId?: string; text?: string }): string => l.itemId ?? rawKey(l.text ?? '')

/** The part of a line the user typed. */
const typedOf = (l: ShoppingListLine): Amount[] => (l.origin === 'manual' ? (l.typed ?? l.amounts) : [])

const sum = (amounts: readonly Amount[]): Amount[] => mergeAmounts(amounts.filter((a) => a.quantity !== undefined))

/**
 * Pure merge: fresh auto lines replace the old auto lines. A typed line and an auto line for the same thing are one
 * line. A tick stays while the need did not grow. Other typed lines stay as they are.
 */
export function mergeLines(
  existing: readonly ShoppingListLine[],
  built: readonly ListLine[],
  removed: Readonly<Record<string, string[]>> = {},
  removedUntil: Readonly<Record<string, string>> = {},
): ShoppingListLine[] {
  // A removed or bought line stays out until a recipe that was not there needs it, or a week added since.
  const wanted = built.filter(
    (l) => !removed[l.key] || l.recipeIds.some((r) => !removed[l.key].includes(r)) || (!!removedUntil[l.key] && (l.lastWeek ?? '') >= removedUntil[l.key]),
  )
  const used = new Set<ShoppingListLine>()
  const planned = wanted.map((l): ShoppingListLine => {
    const id = l.itemId ?? l.key
    const old = existing.filter((x) => !used.has(x) && identity(x) === id)
    old.forEach((x) => used.add(x))
    const isTyped = old.some((x) => x.origin === 'manual')
    const typed = sum(old.flatMap(typedOf))
    const amounts = typed.length ? mergeAmounts([...l.amounts, ...typed]) : l.amounts
    const grew =
      amountsGrew(old.flatMap((x) => x.amounts), amounts) || !!l.unquantified?.some((r) => !old.some((x) => x.recipeIds.includes(r)))
    return {
      key: l.key,
      itemId: l.itemId,
      text: l.itemId ? undefined : l.names.en,
      amounts,
      recipeIds: l.recipeIds,
      checked: old.length > 0 && old.every((x) => x.checked) && !grew,
      origin: isTyped ? 'manual' : 'auto',
      ...(isTyped ? { typed } : {}),
    }
  })
  const rest = existing
    .filter((l) => l.origin === 'manual' && !used.has(l))
    .map(({ typed, ...l }) => (typed ? { ...l, amounts: typed, recipeIds: [] } : l))
  return [...planned, ...rest]
}

/** Put a typed line on the list. A line for the same thing takes the amount and is unticked. */
function addTyped(lines: readonly ShoppingListLine[], add: { itemId?: string; text?: string; amounts: Amount[] }): ShoppingListLine[] {
  const at = lines.findIndex((l) => identity(l) === identity(add))
  if (at < 0) {
    return [...lines, { key: `manual:${crypto.randomUUID()}`, ...add, recipeIds: [], checked: false, origin: 'manual' }]
  }
  return lines.map((l, i) => {
    if (i !== at) return l
    const amounts = add.amounts.length ? mergeAmounts([...l.amounts, ...add.amounts]) : l.amounts
    // A planned line, or one that already is both, also remembers what was typed.
    const both = l.origin === 'auto' || l.typed
    return { ...l, amounts, checked: false, origin: 'manual', ...(both ? { typed: sum([...typedOf(l), ...add.amounts]) } : {}) }
  })
}

/** The removed records of a list after these lines left it by the user's hand. */
function withRemoved(list: ShoppingList, gone: readonly ShoppingListLine[]): Pick<ShoppingList, 'removed' | 'removedUntil'> {
  if (!gone.length) return {}
  const removed = { ...list.removed }
  const removedUntil = { ...list.removedUntil }
  for (const l of gone) {
    const key = identity(l)
    removed[key] = [...new Set([...(removed[key] ?? []), ...l.recipeIds])]
    removedUntil[key] = addDays(list.weekStart, 7 * (list.weeks ?? 1))
  }
  return { removed, removedUntil }
}

/**
 * Open typed lines of earlier weeks move to the list the List tab shows. A list that still covers today keeps
 * its lines until this week has its own. One transaction, so a line moves once.
 */
export async function moveTypedLines(): Promise<void> {
  await db.transaction('rw', db.shoppingLists, async () => {
    const current = currentWeekStart()
    const lists = await db.shoppingLists.toArray()
    const open = (l: ShoppingListLine) => l.origin === 'manual' && !l.checked
    const to = await listWeekToShow(current)
    const sources = lists.filter((l) => l.weekStart < current && l.weekStart !== to && l.lines.some(open))
    if (!sources.length) return
    const target = lists.find((l) => l.weekStart === to) ?? { weekStart: to, lines: [] }
    let lines = target.lines
    for (const source of sources.sort((a, b) => a.weekStart.localeCompare(b.weekStart))) {
      for (const l of source.lines.filter(open)) lines = addTyped(lines, { itemId: l.itemId, text: l.text, amounts: typedOf(l) })
      await db.shoppingLists.put({ ...source, lines: source.lines.filter((l) => !open(l)) })
    }
    await db.shoppingLists.put({ ...target, lines })
  })
}

/** Build or refresh the list for a week, or for it and the weeks after it (`weeks`; a stored multi-week list keeps its span). Keeps typed lines, ticks (unless the need grew) and exportedAt. */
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
      lines: mergeLines(existing?.lines ?? [], built, existing?.removed, existing?.removedUntil),
      ...(existing?.removed ? { removed: existing.removed } : {}),
      ...(existing?.removedUntil ? { removedUntil: existing.removedUntil } : {}),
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

/**
 * Add a typed line. A leading amount is kept, and the rest is matched to a catalog item when it can be, so it lands in
 * the right aisle. False when the list already had it and nothing changed.
 */
export async function addManualLine(weekStart: string, text: string): Promise<boolean> {
  const clean = text.trim()
  if (!clean) return false
  const p = parseIngredientLine(clean)
  const { itemId } = matchIngredient(p.item, p)
  // An unmatched line with a note ("batteries (AA)") stays as typed, so the note is not lost.
  const asTyped = !itemId && p.note !== undefined
  const add = {
    itemId,
    text: itemId ? undefined : asTyped ? clean : p.item,
    amounts: !asTyped && p.quantity !== undefined ? [{ quantity: p.quantity, unit: p.unit }] : [],
  }
  let changed = true
  await mutate(weekStart, (lines) => {
    const had = lines.find((l) => identity(l) === identity(add))
    if (had && !had.checked && !add.amounts.length) changed = false
    return changed ? addTyped(lines, add) : lines
  })
  return changed
}

export async function removeLine(weekStart: string, key: string): Promise<void> {
  await db.transaction('rw', db.shoppingLists, async () => {
    const list = await db.shoppingLists.get(weekStart)
    if (!list) return
    const gone = list.lines.filter((l) => l.key === key && (l.origin === 'auto' || l.recipeIds.length > 0))
    await db.shoppingLists.put({ ...list, lines: list.lines.filter((l) => l.key !== key), ...withRemoved(list, gone) })
  })
}

export async function setLineChecked(weekStart: string, key: string, checked: boolean): Promise<void> {
  await mutate(weekStart, (lines) => lines.map((l) => (l.key === key ? { ...l, checked } : l)))
}

/** The shop is done: ticked items (or, with `all`, every line) are in stock again and leave the list. A bought line without an item has no pantry state, so it is recorded as removed. Returns how many lines were cleared, and the Undo. */
export async function markShopDone(weekStart: string, all = false): Promise<{ count: number; undo: () => Promise<void> }> {
  return db.transaction('rw', db.shoppingLists, db.pantryItems, async () => {
    const list = await db.shoppingLists.get(weekStart)
    if (!list) return { count: 0, undo: async () => {} }
    const bought = list.lines.filter((l) => all || l.checked)
    const itemIds = [...new Set(bought.flatMap((l) => (l.itemId ? [l.itemId] : [])))]
    const stock = (await db.pantryItems.bulkGet(itemIds)).filter((p) => p !== undefined)
    if (itemIds.length) await markBought(itemIds)
    const unknown = bought.filter((l) => !l.itemId && l.recipeIds.length > 0)
    await db.shoppingLists.put({ ...list, lines: list.lines.filter((l) => !bought.includes(l)), ...withRemoved(list, unknown) })
    return { count: bought.length, undo: () => undoShopDone(list, bought, unknown, itemIds, stock) }
  })
}

/** The bought lines and the pantry as it was come back. Everything else that changed on the list since stays. */
async function undoShopDone(was: ShoppingList, bought: ShoppingListLine[], unknown: ShoppingListLine[], itemIds: string[], stock: PantryItem[]): Promise<void> {
  await db.transaction('rw', db.shoppingLists, db.pantryItems, async () => {
    const now = (await db.shoppingLists.get(was.weekStart)) ?? { ...was, lines: [] }
    const removed = { ...now.removed }
    const removedUntil = { ...now.removedUntil }
    for (const key of unknown.map(identity)) {
      if (was.removed?.[key]) removed[key] = was.removed[key]
      else delete removed[key]
      if (was.removedUntil?.[key]) removedUntil[key] = was.removedUntil[key]
      else delete removedUntil[key]
    }
    const back = bought.filter((l) => !now.lines.some((x) => identity(x) === identity(l)))
    await db.shoppingLists.put({ ...now, lines: [...now.lines, ...back], removed, removedUntil })
    await db.pantryItems.bulkDelete(itemIds)
    await db.pantryItems.bulkPut(stock)
  })
}

export async function markExported(weekStart: string): Promise<void> {
  await db.shoppingLists.update(weekStart, { exportedAt: Date.now() })
}

/** Pantry check answers: "no" marks the item out, so it lands on the list. Anything else stays as it is. */
export async function applyPantryAnswers(weekStart: string, outItemIds: readonly string[], weeks = 1): Promise<void> {
  for (const id of outItemIds) await setItemState(id, 'out')
  await buildList(weekStart, weeks)
}

/** Building a list fixes its upcoming weeks, so the plan cannot shift under food already bought. The current week needs no fixing. */
export async function buildList(weekStart: string, weeks = 1): Promise<ShoppingList> {
  for (const w of coveredWeeks(weekStart, weeks)) if (await isUpcoming(w)) await fixWeek(w)
  const list = await refreshShoppingList(weekStart, weeks)
  await moveTypedLines()
  return (await db.shoppingLists.get(weekStart)) ?? list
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
