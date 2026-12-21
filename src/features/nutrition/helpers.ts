// Pure helpers of the recipe screen: the five rows and the notes list (nutrition spec §6, §12).
import type { IngredientLine, NutritionFacts, NutritionNote } from '../../db/types'
import { percentOfRI, roundEnergy, roundGrams, roundSalt, REFERENCE_INTAKE, type Level, type Measure, type Rating } from '../../domain/nutrition'

export const MEASURES: readonly Measure[] = ['energy', 'fat', 'saturates', 'sugars', 'salt']

export interface Row {
  measure: Measure
  unit: 'kcal' | 'g'
  /** Rounded for display. */
  amount: number
  /** Whole percent of the adult reference intake. */
  share: number
  level: Level
}

export function rowsOf(facts: NutritionFacts, rating: Rating): Row[] {
  const rows: Row[] = [
    { measure: 'energy', unit: 'kcal', amount: roundEnergy(facts.energyKcal), share: percentOfRI('energyKcal', facts.energyKcal), level: rating.levels.energy },
    { measure: 'fat', unit: 'g', amount: roundGrams(facts.fat), share: percentOfRI('fat', facts.fat), level: rating.levels.fat },
    { measure: 'saturates', unit: 'g', amount: roundGrams(facts.saturates), share: percentOfRI('saturates', facts.saturates), level: rating.levels.saturates },
    { measure: 'sugars', unit: 'g', amount: roundGrams(facts.sugars), share: percentOfRI('sugars', facts.sugars), level: rating.levels.sugars },
    { measure: 'salt', unit: 'g', amount: roundSalt(facts.salt), share: percentOfRI('salt', facts.salt), level: rating.levels.salt },
  ]
  return rows
}

export { REFERENCE_INTAKE }

export type NoteView = { kind: 'saltAssumed' } | { kind: NutritionNote['kind']; line: string; grams?: number }

/** Notes in reading order. Salt to taste collapses into one sentence; pepper to taste is not mentioned. */
export function notesOf(facts: NutritionFacts, lines: readonly IngredientLine[], saltAssumed: boolean): NoteView[] {
  const text = new Map(lines.map((l) => [l.id, l.rawText]))
  const out: NoteView[] = []
  if (saltAssumed) out.push({ kind: 'saltAssumed' })
  for (const n of facts.assumptions) {
    const line = text.get(n.lineId)
    if (!line) continue
    if (n.kind === 'notCounted' && /\b(salt|salz|pepper|pfeffer)\b/i.test(line)) continue
    if (n.kind === 'assumed' && saltAssumed && /\b(salt|salz)\b/i.test(line)) continue
    out.push({ kind: n.kind, line, grams: n.grams })
  }
  return out
}

/** Parse a typed number; both "," and "." work. Empty or invalid gives undefined. */
export function parseNumber(text: string): number | undefined {
  const s = text.trim().replace(',', '.')
  if (!s) return undefined
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
