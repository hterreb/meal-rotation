// Editable recipe draft shared by manual entry, link import and picture import (pure logic, no React).
import type { ImportedRecipe } from '../../api/contract'
import { ingredientHeading, parseIngredientLine, scaleQuantity } from '../../domain/ingredients'
import { formatAmount, formatQuantity, normalizeUnit, unitLabel, type Lang } from '../../domain/units'
import type { IngredientLine, NutritionValues, Recipe, RecipeTags, SourceType } from '../../db/types'

export interface LineDraft {
  key: string
  /** Set when the line already exists in the database. */
  id?: string
  rawText: string
  /** Text fields: the user types them. */
  qty: string
  unit: string
  item: string
  note: string
  /** Section heading the line sits under. */
  group?: string
  /** Quantity and servings the amount was last typed or parsed at; servings changes scale from here. */
  baseQty?: number
  baseServings?: number
  itemId?: string
  matchConfidence?: number
  /** Item text the match was last tried for; a changed item text means a new try. */
  matchedText?: string
  /** Field values when the draft was made; the original rawText is kept while they are unchanged. */
  sig0?: string
}

export interface RecipeDraft {
  id?: string
  title: string
  image?: Blob
  /** Picture import: the photos the user can pick the recipe photo from (the review screen only; not saved). */
  photos?: Blob[]
  servings: string
  time: string
  sourceUrl: string
  sourceType: SourceType
  /** One step per line. */
  steps: string
  lines: LineDraft[]
  tags: RecipeTags
  /** Fields the import was unsure about: title, servings, totalTime, ingredients, steps. */
  low: string[]
  /** Nutrition the recipe's page states; carried from import to the saved recipe unchanged. */
  statedNutrition?: NutritionValues
  /** Values the user typed in on the recipe screen; an edit of the recipe keeps them. */
  userNutrition?: Partial<NutritionValues>
}

let keySeq = 0
export const newKey = () => `l${Date.now().toString(36)}${(keySeq++).toString(36)}`

/** "1,5" and "1.5" and "1/2" -> number; undefined for empty or unusable text. */
export function parseNum(text: string): number | undefined {
  const t = text.trim().replace(',', '.')
  if (!t) return undefined
  const frac = t.match(/^(\d+)\s*\/\s*(\d+)$/)
  const n = frac ? Number(frac[1]) / Number(frac[2]) : Number(t)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

export function emptyDraft(): RecipeDraft {
  return { title: '', servings: '', time: '', sourceUrl: '', sourceType: 'manual', steps: '', lines: [], tags: {}, low: [] }
}

/** The amount of a line. "1,000" and "1.000" are thousands before g and ml, like in the ingredient parser. */
const lineQty = (l: Pick<LineDraft, 'qty' | 'unit'>): number | undefined =>
  parseNum(/^(?:g|ml)$/.test(normalizeUnit(l.unit) ?? '') ? l.qty.replace(/^\s*([1-9]\d{0,2})[.,](\d{3})\s*$/, '$1$2') : l.qty)

/** Closing the review screen would lose work: an import that is not saved yet, or a draft the user changed. */
export function hasUnsavedWork(draft: RecipeDraft, initial: RecipeDraft): boolean {
  if (initial.id === undefined && initial.sourceType !== 'manual') return true
  // Blobs do not serialise: compare the picture by identity.
  const text = (d: RecipeDraft) => JSON.stringify({ ...d, image: undefined, photos: undefined })
  return draft.image !== initial.image || text(draft) !== text(initial)
}

const sig = (l: Pick<LineDraft, 'qty' | 'unit' | 'item' | 'note'>) => [l.qty, l.unit, l.item, l.note].join('\u0001')

export function lineFromRaw(raw: string, servings: number | undefined, lang: Lang): LineDraft {
  const p = parseIngredientLine(raw)
  const l = {
    key: newKey(),
    rawText: raw,
    qty: p.quantity === undefined ? '' : formatQuantity(p.quantity, lang),
    unit: p.unit ? unitLabel(p.unit, lang, p.quantity) : '',
    item: p.item,
    note: p.note ?? '',
    baseQty: p.quantity,
    baseServings: servings,
  }
  return { ...l, sig0: sig(l) }
}

export function lineFromRecord(l: IngredientLine, servings: number | undefined, lang: Lang): LineDraft {
  const p = l.itemText === undefined ? parseIngredientLine(l.rawText) : undefined
  const quantity = p ? p.quantity : l.quantity
  const unit = p ? p.unit : l.unit
  const item = p ? p.item : l.itemText!
  const note = p ? p.note : l.note
  const d = {
    key: l.id,
    id: l.id,
    rawText: l.rawText,
    qty: quantity === undefined ? '' : formatQuantity(quantity, lang),
    unit: unit ? unitLabel(unit, lang, quantity) : '',
    item,
    note: note ?? '',
    baseQty: quantity,
    baseServings: servings,
    itemId: l.itemId,
    matchConfidence: l.matchConfidence,
    matchedText: item,
    ...(l.group ? { group: l.group } : {}),
  }
  return { ...d, sig0: sig(d) }
}

/** Heading lines ("For the sauce:") set the group of the lines after them and are not lines themselves. */
function linesFromImported(raws: readonly string[], servings: number | undefined, lang: Lang): LineDraft[] {
  const out: LineDraft[] = []
  let group: string | undefined
  for (const s of raws) {
    if (!s.trim()) continue
    const heading = ingredientHeading(s)
    if (heading) group = heading
    else out.push({ ...lineFromRaw(s, servings, lang), ...(group ? { group } : {}) })
  }
  return out
}

export function draftFromImported(
  r: ImportedRecipe,
  opts: { sourceType: SourceType; lowConfidence?: readonly string[]; image?: Blob; photos?: Blob[]; sourceUrl?: string },
  lang: Lang,
): RecipeDraft {
  return {
    title: r.title ?? '',
    image: opts.image,
    ...(opts.photos && opts.photos.length > 1 ? { photos: opts.photos } : {}),
    servings: r.servings ? String(r.servings) : '',
    time: r.totalTime ? String(r.totalTime) : '',
    sourceUrl: opts.sourceUrl ?? r.sourceUrl ?? '',
    sourceType: opts.sourceType,
    steps: (r.steps ?? []).join('\n'),
    lines: linesFromImported(r.ingredients ?? [], r.servings, lang),
    tags: { ...r.tags },
    low: [...(opts.lowConfidence ?? [])],
    ...(r.nutrition ? { statedNutrition: { ...r.nutrition } } : {}),
  }
}

export function draftFromRecipe(r: Recipe, lines: IngredientLine[], lang: Lang): RecipeDraft {
  return {
    id: r.id,
    title: r.title,
    image: r.image,
    servings: r.servings ? String(r.servings) : '',
    time: r.totalTime ? String(r.totalTime) : '',
    sourceUrl: r.sourceUrl ?? '',
    sourceType: r.sourceType,
    steps: r.steps.join('\n'),
    lines: lines.map((l) => lineFromRecord(l, r.servings, lang)),
    tags: { ...r.tags },
    low: [],
    ...(r.statedNutrition ? { statedNutrition: { ...r.statedNutrition } } : {}),
    ...(r.userNutrition ? { userNutrition: { ...r.userNutrition } } : {}),
  }
}

/** Servings changed: scale every amount from the value it was typed at. */
export function withServings(draft: RecipeDraft, servings: string, lang: Lang): RecipeDraft {
  const to = parseNum(servings)
  if (!to || to <= 0) return { ...draft, servings }
  return {
    ...draft,
    servings,
    lines: draft.lines.map((l) => {
      if (l.baseQty === undefined) return l
      const q = scaleQuantity(l.baseQty, l.baseServings, to)
      return q === undefined ? l : { ...l, qty: formatQuantity(q, lang) }
    }),
  }
}

/** The user typed an amount: that value is the new base for scaling. */
export function withQty(draft: RecipeDraft, key: string, qty: string): RecipeDraft {
  return {
    ...draft,
    lines: draft.lines.map((l) => (l.key === key ? { ...l, qty, baseQty: lineQty({ qty, unit: l.unit }), baseServings: parseNum(draft.servings) } : l)),
  }
}

/** Text of a line as it reads in a recipe: "2 tbsp olive oil, extra virgin". */
export function composeRaw(l: Pick<LineDraft, 'qty' | 'unit' | 'item' | 'note'>): string {
  const head = [l.qty.trim(), l.unit.trim(), l.item.trim()].filter(Boolean).join(' ')
  return l.note.trim() ? `${head}, ${l.note.trim()}` : head
}

export const splitSteps = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean)

export function toRecipe(draft: RecipeDraft, id: string): Recipe {
  const servings = parseNum(draft.servings)
  const totalTime = parseNum(draft.time)
  const tags: RecipeTags = {}
  for (const k of ['dishType', 'mainIngredient', 'cuisine'] as const) {
    const v = draft.tags[k]?.trim()
    if (v) tags[k] = v
  }
  if (draft.tags.effort) tags.effort = draft.tags.effort
  if (draft.tags.device) tags.device = draft.tags.device
  const r: Recipe = { id, title: draft.title.trim(), steps: splitSteps(draft.steps), sourceType: draft.sourceType, tags }
  if (draft.image) r.image = draft.image
  if (servings) r.servings = servings
  if (totalTime) r.totalTime = totalTime
  if (draft.sourceUrl.trim()) r.sourceUrl = draft.sourceUrl.trim()
  if (draft.statedNutrition) r.statedNutrition = draft.statedNutrition
  if (draft.userNutrition) r.userNutrition = draft.userNutrition
  return r
}

/** Lines without matches yet. `rawText` is rebuilt only when the user changed a field, so the original text survives. */
export function toLines(draft: RecipeDraft, recipeId: string, newId: () => string = () => crypto.randomUUID()): IngredientLine[] {
  return draft.lines
    .filter((l) => composeRaw(l))
    .map((l) => {
      const quantity = lineQty(l)
      const unitText = l.unit.trim()
      const unit = unitText ? (normalizeUnit(unitText) ?? unitText) : undefined
      const line: IngredientLine = { id: l.id ?? newId(), recipeId, rawText: l.sig0 !== undefined && l.sig0 === sig(l) ? l.rawText : composeRaw(l), itemText: l.item.trim() }
      if (quantity !== undefined) line.quantity = quantity
      if (unit) line.unit = unit
      if (l.note.trim()) line.note = l.note.trim()
      if (l.group?.trim()) line.group = l.group.trim()
      if (l.itemId) line.itemId = l.itemId
      if (l.matchConfidence !== undefined) line.matchConfidence = l.matchConfidence
      return line
    })
}

/** Display text of a stored line at a chosen serving count. */
export function lineText(l: IngredientLine, from: number | undefined, to: number | undefined, lang: Lang): string {
  if (l.quantity === undefined || l.itemText === undefined) return l.rawText
  const q = scaleQuantity(l.quantity, from, to)
  const amount = formatAmount({ quantity: q, unit: l.unit }, lang)
  const head = [amount, l.itemText].filter(Boolean).join(' ')
  return l.note ? `${head}, ${l.note}` : head
}
