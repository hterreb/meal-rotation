// Checks on the generated composition tables (nutrition spec §4): every row belongs to a known item and holds
// eight per-100 g values in a sane range. The extractors in scripts/nutrition/ write these files.
import { describe, expect, it } from 'vitest'
import items from './items.json'

const tables = import.meta.glob<{ default: { source: Record<string, string>; items: Record<string, { ref: string; v: (number | null)[] }> } }>(
  ['./*.json', '!./items.json'],
  { eager: true },
)

describe.each(Object.entries(tables))('%s', (_, { default: t }) => {
  it('names its source and licence', () => {
    for (const k of ['name', 'version', 'url', 'licence', 'attribution']) expect(t.source[k], k).toBeTruthy()
  })
  it('has rows for known food items only, with eight sane values', () => {
    const known = items as Record<string, { nonFood?: boolean }>
    for (const [id, row] of Object.entries(t.items)) {
      // "<id>_lean": the lean entry of a known item (nutrition.ts).
      const item = id.replace(/_lean$/, '')
      expect(known[item], id).toBeDefined()
      expect(known[item].nonFood, id).toBeFalsy()
      expect(row.ref, id).toBeTruthy()
      expect(row.v, id).toHaveLength(8)
      const [kcal, fat, sat, carb, sugars, , protein, salt] = row.v
      for (const x of row.v) if (x !== null) expect(x, id).toBeGreaterThanOrEqual(0)
      // Pure fat is the ceiling: USDA lard has 902 kcal.
      if (kcal !== null) expect(kcal, id).toBeLessThanOrEqual(902)
      for (const g of [fat, protein, salt]) if (g !== null) expect(g, id).toBeLessThanOrEqual(100)
      if (carb !== null) expect(carb, id).toBeLessThanOrEqual(110) // CoFID counts carbohydrate as monosaccharide equivalents: sugar is 105 g
      if (sat !== null && fat !== null) expect(sat, id).toBeLessThanOrEqual(fat + 0.5)
      if (sugars !== null && carb !== null && carb > 0) expect(sugars, id).toBeLessThanOrEqual(carb + 1)
    }
  })
})
