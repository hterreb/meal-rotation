// Shopping list, pantry check and Bring! lines (spec §6, §8). Pure functions over plain data.

import type { IngredientLine, Item, PantryItem, WeekPlan } from '../db/types'
import { AISLES, CATALOG, type AisleId } from './catalog'
import { parseIngredientLine, scaleQuantity } from './ingredients'
import { MATCH_THRESHOLD } from './match'
import { formatAmount, mergeAmounts, normalizeUnit, type Amount, type Lang } from './units'

/** One planned recipe with the lines to shop for. Pass a recipe twice when it is planned on two days. */
export interface PlannedRecipe {
  recipeId: string
  /** Servings the recipe's amounts are written for. */
  baseServings?: number
  /** Servings the household cooks. No scaling when either is missing. */
  servings?: number
  lines: readonly IngredientLine[]
  /** The week it is planned in. */
  weekStart?: string
}

export interface ListLine {
  /** Stable per list: the item id, or `raw:` plus the normalised text for an unmatched line. */
  key: string
  /** Unset for a line that matched no item; it is shown as written (`names`). */
  itemId?: string
  names: { en: string; de: string }
  aisle: string
  /** Merged amounts. Incompatible units sit side by side, e.g. 1 tin + 400 g. */
  amounts: Amount[]
  /** Every recipe that needs this line. */
  recipeIds: string[]
  /** Recipes that need it without giving an amount. */
  unquantified?: string[]
  /** The latest week that needs it. */
  lastWeek?: string
}

export interface BuildOptions {
  /** Items the user created outside the static catalog. */
  extraItems?: readonly Item[]
}

const CATALOG_BY_ID = new Map(CATALOG.map((c) => [c.id, c]))
const AISLE_INDEX = new Map(AISLES.map((a, i) => [a.id as string, i]))

interface ItemInfo {
  names: { en: string; de: string }
  aisle: string
}

function itemInfo(itemId: string, extra: ReadonlyMap<string, Item>): ItemInfo | undefined {
  const c = CATALOG_BY_ID.get(itemId)
  if (c) return { names: c.name, aisle: c.aisle }
  const e = extra.get(itemId)
  return e ? { names: { en: e.name, de: e.name }, aisle: e.aisle } : undefined
}

/** Recipe ids of the days that are planned. Skipped and cooked days need no shopping. */
export function plannedRecipeIds(plan: WeekPlan): string[] {
  return plan.days.filter((d) => d.status === 'planned' && d.recipeId).map((d) => d.recipeId as string)
}

function lineAmount(line: IngredientLine, factor: number, servings: { base?: number; target?: number }): Amount {
  if (line.quantity === undefined) return {}
  const q = factor === 1 ? line.quantity : scaleQuantity(line.quantity, servings.base, servings.target)
  const unit = normalizeUnit(line.unit) ?? (line.unit || undefined)
  return { quantity: q, unit }
}

/** A line's item id when it holds a usable link: set, and not a low-confidence guess. */
function linkedItemId(line: IngredientLine, extra: ReadonlyMap<string, Item>): string | undefined {
  if (!line.itemId) return undefined
  if (line.matchConfidence !== undefined && line.matchConfidence < MATCH_THRESHOLD) return undefined
  return itemInfo(line.itemId, extra) ? line.itemId : undefined
}

export function rawKey(text: string): string {
  return 'raw:' + text.toLowerCase().replace(/\s+/g, ' ').trim()
}

function inStockIds(pantry: readonly PantryItem[]): Set<string> {
  return new Set(pantry.filter((p) => p.state === 'in stock').map((p) => p.itemId))
}

interface Accum {
  line: Omit<ListLine, 'amounts'>
  raw: Amount[]
}

function collect(
  planned: readonly PlannedRecipe[],
  extra: ReadonlyMap<string, Item>,
  skip: (itemId: string) => boolean,
): Accum[] {
  const acc = new Map<string, Accum>()
  for (const recipe of planned) {
    const factor = recipe.baseServings && recipe.servings ? recipe.servings / recipe.baseServings : 1
    for (const line of recipe.lines) {
      const itemId = linkedItemId(line, extra)
      if (itemId && skip(itemId)) continue
      let entry: Accum | undefined
      if (itemId) {
        const info = itemInfo(itemId, extra) as ItemInfo
        entry = acc.get(itemId)
        if (!entry) {
          entry = { line: { key: itemId, itemId, names: info.names, aisle: info.aisle, recipeIds: [] }, raw: [] }
          acc.set(itemId, entry)
        }
      } else {
        // Unmatched: kept on the list as written, never dropped.
        const text = parseIngredientLine(line.rawText).item || line.rawText.trim()
        const k = rawKey(text)
        entry = acc.get(k)
        if (!entry) {
          entry = { line: { key: k, names: { en: text, de: text }, aisle: 'other', recipeIds: [] }, raw: [] }
          acc.set(k, entry)
        }
      }
      entry.raw.push(lineAmount(line, factor, { base: recipe.baseServings, target: recipe.servings }))
      if (!entry.line.recipeIds.includes(recipe.recipeId)) entry.line.recipeIds.push(recipe.recipeId)
      if (line.quantity === undefined) entry.line.unquantified = [...new Set([...(entry.line.unquantified ?? []), recipe.recipeId])]
      if (recipe.weekStart && recipe.weekStart > (entry.line.lastWeek ?? '')) entry.line.lastWeek = recipe.weekStart
    }
  }
  return [...acc.values()]
}

function aisleRank(aisle: string): number {
  return AISLE_INDEX.get(aisle) ?? AISLE_INDEX.get('other')!
}

/**
 * The week's list: all planned recipes' lines, scaled per recipe, minus items in stock,
 * merged per item across recipes. Sorted in shop order (aisle, then first appearance).
 */
export function buildShoppingList(
  planned: readonly PlannedRecipe[],
  pantry: readonly PantryItem[] = [],
  options: BuildOptions = {},
): ListLine[] {
  const extra = new Map((options.extraItems ?? []).map((i) => [i.id, i]))
  const stock = inStockIds(pantry)
  return collect(planned, extra, (id) => stock.has(id))
    .map((a) => ({ ...a.line, amounts: mergeAmounts(a.raw) }))
    .map((l, i) => ({ l, i }))
    .sort((a, b) => aisleRank(a.l.aisle) - aisleRank(b.l.aisle) || a.i - b.i)
    .map((x) => x.l)
}

export interface AisleGroup {
  aisle: string
  label: { en: string; de: string }
  lines: ListLine[]
}

/** Groups lines by aisle in shop order, alphabetical inside an aisle; empty aisles are left out. */
export function groupByAisle(lines: readonly ListLine[], lang: Lang): AisleGroup[] {
  return AISLES.map((a) => ({
    aisle: a.id as string,
    label: a.label,
    lines: lines
      .filter((l) => (AISLE_INDEX.has(l.aisle) ? l.aisle : 'other') === a.id)
      .sort((x, y) => x.names[lang].localeCompare(y.names[lang], lang)),
  })).filter((g) => g.lines.length > 0)
}

export interface PantryCheckItem {
  itemId: string
  names: { en: string; de: string }
  aisle: string
  recipeIds: string[]
  amounts: Amount[]
}

/**
 * "Still got these?": the week's ingredients whose item the pantry says is in stock.
 * Items marked out, and everything unmatched, go straight to the list.
 */
export function pantryCheckItems(
  planned: readonly PlannedRecipe[],
  pantry: readonly PantryItem[],
  options: BuildOptions = {},
): PantryCheckItem[] {
  const extra = new Map((options.extraItems ?? []).map((i) => [i.id, i]))
  const stock = inStockIds(pantry)
  return collect(planned, extra, (id) => !stock.has(id))
    .filter((a) => a.line.itemId)
    .map((a) => ({
      itemId: a.line.itemId as string,
      names: a.line.names,
      aisle: a.line.aisle,
      recipeIds: a.line.recipeIds,
      amounts: mergeAmounts(a.raw),
    }))
    .map((x, i) => ({ x, i }))
    .sort((a, b) => aisleRank(a.x.aisle) - aisleRank(b.x.aisle) || a.i - b.i)
    .map((e) => e.x)
}

/**
 * Bring! lines as "Item (amount unit)"; all merged amounts share one bracket, joined by " + ".
 * Tested 18 Dec 2026 against Bring!'s recipe parser (de + en), item name -> spec:
 *
 *   unit                         "2 Dosen Tomaten" (old)    "Tomaten (2 Dosen)" (chosen)
 *   g, kg, ml, l, 1,5 kg, 1/2    ok                         ok, clean name, spec kept
 *   EL/TL, tbsp/tsp, Prise,      ok                         ok
 *   Bund, Stück, Dose, tin, can  ok (Dose), jar/pack untested   ok
 *   Glas/Gläser, Zehe/Zehen,     name "Gläser Gurken",      ok, name clean, spec "2 Gläser"
 *   jar, pack, clove(s)          spec "2": unit lost
 *   merged 1 Dose + 400 g        name "Tomaten + 400 g"     ok, spec "1 Dose + 400 g"
 *   plain count (6)              ok                         ok, spec "6"
 *   "Tomaten, 2 Dosen" also parsed cleanly; "2 x Tomaten (Dose)" did not (name "x Tomaten").
 * Bring! may singularise the name (Gurken -> Gurke); that is its own matching.
 */
export function toBringLines(lines: readonly ListLine[], lang: Lang): string[] {
  const out: string[] = []
  for (const line of lines) {
    const name = line.names[lang]
    const amounts = line.amounts.map((a) => formatAmount(a, lang)).filter(Boolean)
    out.push(amounts.length ? `${name} (${amounts.join(' + ')})` : name)
  }
  return out
}

export type { AisleId }
