// Defensive coercion of model output. Never trust the model: coerce or drop bad fields.
import type { ImportedRecipe, LinkResult, RecipeTags, ScanFind } from '../src/api/contract'
import { DEVICES, type Effort, type NutritionValues } from '../src/db/types'
import { effortFromTime } from '../src/domain/effort'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function str(v: unknown, max = 200): string | undefined {
  if (typeof v !== 'string' && typeof v !== 'number') return undefined
  const s = String(v).replace(/\s+/g, ' ').trim()
  return s ? s.slice(0, max) : undefined
}

export function strings(v: unknown, maxItems: number, maxLen = 300): string[] {
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : []
  const out: string[] = []
  for (const x of arr) {
    const s = str(typeof x === 'object' && x !== null ? (x as Record<string, unknown>).text ?? (x as Record<string, unknown>).name : x, maxLen)
    if (s) out.push(s)
    if (out.length >= maxItems) break
  }
  return out
}

export function num(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined
}

export function confidence(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  if (!Number.isFinite(n)) return 0
  // Some models answer 0-100.
  return Math.min(1, Math.max(0, n > 1 && n <= 100 ? n / 100 : n))
}

const EFFORTS: readonly Effort[] = ['quick', 'normal', 'slow']

export function coerceTags(v: unknown): RecipeTags {
  const o = isObj(v) ? v : {}
  const tags: RecipeTags = {}
  // The client looks tags up as object keys: drop names every object already has ('constructor', '__proto__').
  const lower = (x: unknown) => {
    const s = str(x, 40)?.toLowerCase()
    return s && !(s in Object.prototype) ? s : undefined
  }
  const dishType = lower(o.dishType)
  const mainIngredient = lower(o.mainIngredient)
  const cuisine = lower(o.cuisine)
  if (dishType) tags.dishType = dishType
  if (mainIngredient) tags.mainIngredient = mainIngredient
  if (cuisine) tags.cuisine = cuisine
  const effort = str(o.effort, 10)?.toLowerCase()
  if (effort && (EFFORTS as readonly string[]).includes(effort)) tags.effort = effort as Effort
  // "air fryer", "air-fryer" and "airFryer" are one device.
  const key = str(o.device, 20)?.toLowerCase().replace(/[\s_-]/g, '')
  const device = DEVICES.find((d) => d.toLowerCase() === key)
  if (device) tags.device = device
  return tags
}

/** Stated nutrition from page data: all five required values present and plausible, else dropped. */
export function coerceNutrition(v: unknown): NutritionValues | undefined {
  if (!isObj(v)) return undefined
  const n = (x: unknown) => num(x, 0, 5000)
  const energyKcal = n(v.energyKcal)
  const fat = n(v.fat)
  const saturates = n(v.saturates)
  const sugars = n(v.sugars)
  const salt = n(v.salt)
  if (energyKcal === undefined || energyKcal >= 5000 || fat === undefined || saturates === undefined || sugars === undefined || salt === undefined) return undefined
  const out: NutritionValues = { energyKcal, fat, saturates, sugars, salt }
  for (const k of ['carbohydrate', 'fibre', 'protein', 'servingWeight'] as const) {
    const x = n(v[k])
    if (x !== undefined) out[k] = x
  }
  const grams = [fat, saturates, sugars, salt, out.carbohydrate, out.fibre, out.protein]
  return grams.every((g) => g === undefined || g <= 1000) ? out : undefined
}

/** Effort from total time when AI is unavailable. */
export function heuristicTags(totalTime?: number): RecipeTags {
  const effort = effortFromTime(totalTime)
  return effort ? { effort } : {}
}

export function withEffortFallback(tags: RecipeTags, totalTime?: number): RecipeTags {
  return tags.effort ? tags : { ...heuristicTags(totalTime), ...tags }
}

const FIELDS: (keyof ImportedRecipe)[] = ['title', 'image', 'servings', 'ingredients', 'steps', 'totalTime', 'sourceUrl', 'tags']

/** Recipe from raw model JSON. Returns null when there is no title or no ingredient. */
export function coerceRecipe(v: unknown): ImportedRecipe | null {
  if (!isObj(v)) return null
  const title = str(v.title, 160)
  const ingredients = strings(v.ingredients, 80)
  if (!title || ingredients.length === 0) return null
  const recipe: ImportedRecipe = {
    title,
    ingredients,
    steps: strings(v.steps, 60, 1500),
    tags: coerceTags(v.tags ?? v),
  }
  const servings = num(v.servings, 1, 100)
  if (servings !== undefined) recipe.servings = Math.round(servings)
  const time = num(v.totalTimeMinutes ?? v.totalTime, 1, 60 * 24 * 3)
  if (time !== undefined) recipe.totalTime = Math.round(time)
  return recipe
}

/** Field names the model flagged as uncertain; unknown names are dropped, missing required fields are flagged too. */
export function coerceLowConfidence(v: unknown, recipe: ImportedRecipe): (keyof ImportedRecipe)[] {
  const out = new Set<keyof ImportedRecipe>()
  for (const x of Array.isArray(v) ? v : []) {
    const raw = typeof x === 'string' ? x : ''
    const key = raw === 'totalTimeMinutes' ? 'totalTime' : raw
    if ((FIELDS as string[]).includes(key) && key !== 'sourceUrl' && key !== 'image') out.add(key as keyof ImportedRecipe)
  }
  if (recipe.servings === undefined) out.add('servings')
  if (recipe.totalTime === undefined) out.add('totalTime')
  if (recipe.steps.length === 0) out.add('steps')
  return [...out]
}

/** Links with itemIds restricted to the catalog; everything else becomes null. */
export function coerceLinks(v: unknown, inputIds: string[], catalogIds: ReadonlySet<string>): LinkResult[] {
  const byId = new Map<string, LinkResult>()
  const arr = isObj(v) ? v.links : v
  for (const x of Array.isArray(arr) ? arr : []) {
    if (!isObj(x)) continue
    const id = str(x.id, 100)
    if (!id || !inputIds.includes(id) || byId.has(id)) continue
    const itemId = typeof x.itemId === 'string' && catalogIds.has(x.itemId) ? x.itemId : null
    byId.set(id, { id, itemId, confidence: itemId ? confidence(x.confidence) : 0 })
  }
  return inputIds.map((id) => byId.get(id) ?? { id, itemId: null, confidence: 0 })
}

/** Scan finds from model names; `matchName` maps a name to a catalog id (or undefined). Deduplicated, best confidence wins. */
export function coerceFinds(v: unknown, matchName: (name: string) => string | undefined): ScanFind[] {
  const best = new Map<string, number>()
  const arr = isObj(v) ? v.items : v
  for (const x of Array.isArray(arr) ? arr : []) {
    const name = isObj(x) ? str(x.name ?? x.item, 80) : str(x, 80)
    if (!name) continue
    const itemId = matchName(name)
    if (!itemId) continue
    const c = isObj(x) ? confidence(x.confidence) : 0.5
    if (c < 0.3) continue
    if ((best.get(itemId) ?? -1) < c) best.set(itemId, c)
  }
  return [...best].map(([itemId, c]) => ({ itemId, confidence: Math.round(c * 100) / 100 })).sort((a, b) => b.confidence - a.confidence)
}
