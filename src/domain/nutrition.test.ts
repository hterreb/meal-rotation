import { describe, expect, it } from 'vitest'
import type { IngredientLine, NutritionFacts, NutritionValues, PlannedDay, Recipe } from '../db/types'
import {
  balanceChecks, calculateNutrition, lineGrams, nutritionFacts, percentOfRI, rateRecipe, roundEnergy, roundGrams, roundSalt,
  tableFor, weekNutrition, type NutritionData, type Rating,
} from './nutrition'

const line = (o: Partial<IngredientLine> & { id: string }): IngredientLine => ({ recipeId: 'r', rawText: o.itemText ?? o.id, ...o })

// kcal, fat, saturates, carbohydrate, sugars, fibre, protein, salt per 100 g
const data: NutritionData = {
  items: {
    onion: { group: 'vegetable', units: { piece: 110 } },
    olive_oil: { group: 'other', density: 0.92 },
    pasta: { group: 'wholegrain', cooked: 2.5 },
    lentils: { group: 'pulse', cooked: 2.5 },
    chicken: { group: 'meat' },
    cod: { group: 'fish' },
    salt: { group: 'other' },
    stock_cubes: { group: 'other' },
    prepared_stock: { group: 'other' },
    foil: { group: 'other', nonFood: true },
    mystery: { group: 'other' },
  },
  table: {
    items: {
      onion: { v: [40, 0.1, 0, 9, 4, 1.7, 1, 0] },
      olive_oil: { v: [900, 100, 14, 0, 0, 0, 0, 0] },
      pasta: { v: [350, 2, 0.5, 70, 3, 3, 12, 0.02] },
      lentils: { v: [300, 1, 0.1, 50, 2, 10, 24, null] },
      chicken: { v: [120, 2, 0.5, 0, 0, 0, 22, 0.2] },
      prepared_stock: { v: [2, 0, 0, 0, 0, 0, 0.1, 0.6] },
    },
  },
  fallback: { items: { cod: { v: [80, 0.7, 0.1, 0, 0, 0, 18, 0.2] }, lentils: { v: [999, 9, 9, 9, 9, 9, 9, 0.05] } } },
}

describe('lineGrams', () => {
  it('converts weights and volumes', () => {
    expect(lineGrams({ rawText: '', quantity: 2, unit: 'kg' }).grams).toBe(2000)
    expect(lineGrams({ rawText: '', quantity: 200, unit: 'ml' }, { density: 0.5 }).grams).toBe(100)
    expect(lineGrams({ rawText: '', quantity: 2, unit: 'tbsp' }).grams).toBe(30)
    expect(lineGrams({ rawText: '', quantity: 1, unit: 'cup' }).grams).toBe(240)
    expect(lineGrams({ rawText: '', quantity: 2, unit: 'tsp' }).grams).toBe(10)
    expect(lineGrams({ rawText: '', quantity: 2, unit: 'pinch' }).grams).toBe(1)
    expect(lineGrams({ rawText: '', quantity: 1, unit: 'dash' }).grams).toBe(1)
  })
  it('uses item units and piece for a bare count', () => {
    expect(lineGrams({ rawText: '', quantity: 2 }, { units: { piece: 110 } }).grams).toBe(220)
    expect(lineGrams({ rawText: '', quantity: 2, unit: 'clove' }, { units: { clove: 4 } }).grams).toBe(8)
  })
  it('notes the odd cases', () => {
    expect(lineGrams({ rawText: 'oil for frying', itemId: 'olive_oil' }, { density: 0.92 })).toEqual({ grams: 13.8, note: 'assumed' })
    expect(lineGrams({ rawText: 'salt', itemId: 'salt' }).note).toBe('notCounted')
    expect(lineGrams({ rawText: 'Salz nach Geschmack', quantity: 1, unit: 'tsp' }).note).toBe('notCounted')
    expect(lineGrams({ rawText: 'chilli, optional', quantity: 1 }).note).toBe('notCounted')
    expect(lineGrams({ rawText: '1 onion', quantity: 1 }).note).toBe('noWeight')
    expect(lineGrams({ rawText: '1 tin tomatoes', quantity: 1, unit: 'tin' }, { units: {} }).note).toBe('noWeight')
  })
})

describe('calculateNutrition', () => {
  const recipe = { servings: 2 }
  it('sums, divides by servings and applies cooked weight', () => {
    const c = calculateNutrition(recipe, [
      line({ id: '1', itemId: 'pasta', quantity: 200, unit: 'g' }),
      line({ id: '2', itemId: 'onion', quantity: 2 }),
      line({ id: '3', itemText: 'water', quantity: 500, unit: 'ml' }),
      line({ id: '4', itemId: 'foil', quantity: 1 }),
      line({ id: '5', itemId: 'salt', itemText: 'salt', rawText: 'salt' }),
    ], data)!
    expect(c.values.energyKcal).toBeCloseTo((700 + 88) / 2)
    expect(c.servingWeight).toBeCloseTo((500 + 220 + 500) / 2)
    expect(c.wholegrainGrams).toBe(250)
    expect(c.vegetableGrams).toBe(110)
    expect(c.coverage).toBe(1)
    expect(c.saltNotCounted).toBe(true)
    expect(c.notes.map((n) => n.kind)).toEqual(['notCounted'])
  })
  it('uses the fallback table per missing value, prepared stock and pulses at cooked weight', () => {
    const c = calculateNutrition(recipe, [
      line({ id: '1', itemId: 'cod', quantity: 200, unit: 'g' }),
      line({ id: '2', itemId: 'lentils', quantity: 100, unit: 'g' }),
      line({ id: '3', itemId: 'stock_cubes', quantity: 1, unit: 'l' }),
    ], data)!
    expect(c.fishGrams).toBe(100)
    expect(c.pulseGrams).toBe(125)
    expect(c.vegetableGrams).toBe(125)
    expect(c.values.salt).toBeCloseTo(((200 * 0.2) / 100 + 0.05 + 10 * 0.6) / 2) // lentil salt is null in the table: the fallback gives it
    expect(c.values.energyKcal).toBeCloseTo((160 + 300 + 20) / 2) // the table's own lentil energy wins over the fallback
    expect(c.coverage).toBe(1)
  })
  it('counts unmatched weight as uncovered and leaves weightless lines out', () => {
    const c = calculateNutrition(recipe, [
      line({ id: '1', itemId: 'chicken', quantity: 300, unit: 'g' }),
      line({ id: '2', itemId: 'mystery', quantity: 100, unit: 'g' }),
      line({ id: '3', itemText: 'fresh herbs' }),
    ], data)!
    expect(c.coverage).toBeCloseTo(0.75)
    expect(c.meatGrams).toBe(150)
    expect(c.notes).toEqual([{ lineId: '3', kind: 'unmatched' }])
  })
  it('has nothing without servings', () => {
    expect(calculateNutrition({}, [], data)).toBeUndefined()
  })
})

describe('nutritionFacts', () => {
  const lines = [line({ id: '1', itemId: 'chicken', quantity: 400, unit: 'g' }), line({ id: '2', itemId: 'olive_oil', quantity: 1, unit: 'tbsp' })]
  const rec = (o: Partial<Recipe> = {}) => ({ id: 'r', servings: 2, ...o })
  it('calculates when covered', () => {
    const r = nutritionFacts(rec(), lines, data)
    expect(r.status).toBe('ok')
    if (r.status === 'ok') {
      expect(r.facts.origin).toBe('calculated')
      expect(r.facts.energyKcal).toBeCloseTo((480 + 15 * 0.92 * 9) / 2)
      expect(r.facts.servingWeight).toBeCloseTo((400 + 13.8) / 2)
    }
  })
  it('reports no servings and not enough data', () => {
    expect(nutritionFacts(rec({ servings: undefined }), lines, data).status).toBe('noServings')
    expect(nutritionFacts(rec(), [line({ id: '1', itemId: 'mystery', quantity: 100, unit: 'g' })], data).status).toBe('notEnoughData')
  })
  it('lets stated values stand in for low coverage and user values win', () => {
    const stated: NutritionValues = { energyKcal: 500, fat: 20, saturates: 5, sugars: 4, salt: 1.2, servingWeight: 350 }
    const poor = [line({ id: '1', itemId: 'mystery', quantity: 100, unit: 'g' })]
    const r = nutritionFacts(rec({ statedNutrition: stated, userNutrition: { fat: 9 } }), poor, data)
    expect(r.status).toBe('ok')
    if (r.status === 'ok') {
      expect(r.facts.origin).toBe('user')
      expect(r.facts.fat).toBe(9)
      expect(r.facts.energyKcal).toBe(500)
      expect(r.facts.servingWeight).toBe(350)
    }
  })
  it('flags a stated value far from the calculation', () => {
    const near = nutritionFacts(rec({ statedNutrition: { energyKcal: 250, fat: 1, saturates: 1, sugars: 1, salt: 1 } }), lines, data)
    const far = nutritionFacts(rec({ statedNutrition: { energyKcal: 600, fat: 1, saturates: 1, sugars: 1, salt: 1 } }), lines, data)
    expect(near.status === 'ok' && near.facts.origin).toBe('recipe')
    expect(near.status === 'ok' && near.facts.calculationDiffers).toBeUndefined()
    expect(far.status === 'ok' && far.facts.calculationDiffers).toBe(true)
  })
})

// 400 g servings: fat amber 12..21 g, red above 21 g; saturates amber 6..; salt amber 1.2..1.8
const v = (o: Partial<NutritionValues> = {}): NutritionValues => ({ energyKcal: 500, fat: 8, saturates: 2, sugars: 8, salt: 0.8, servingWeight: 400, ...o })

describe('rateRecipe (spec §5 examples)', () => {
  it('undefined without a serving weight', () => {
    expect(rateRecipe(v({ servingWeight: undefined }))).toBeUndefined()
  })
  it('dal: all low, two plus points, clamped to 10, Light', () => {
    const r = rateRecipe(v({ fat: 6, saturates: 1, sugars: 6, salt: 0.5, fibre: 12 }), 200)!
    expect(Object.values(r.levels)).toEqual(['low', 'low', 'low', 'low', 'low'])
    expect(r.plus).toEqual({ fibre: true, vegetables: true })
    expect(r.score).toBe(10)
    expect(r.label).toBe('light')
  })
  it('fish tacos: fat and salt amber, 8, Light', () => {
    const r = rateRecipe(v({ fat: 14, saturates: 4, sugars: 16, salt: 1.4 }))!
    expect(r.levels).toMatchObject({ fat: 'medium', salt: 'medium', saturates: 'low', energy: 'low' })
    expect(r.score).toBe(8)
    expect(r.label).toBe('light')
  })
  it('lemon chicken: red fat, 8, Medium', () => {
    const r = rateRecipe(v({ fat: 25, saturates: 4, sugars: 16, salt: 1 }))!
    expect(r.levels.fat).toBe('high')
    expect(r.score).toBe(8)
    expect(r.label).toBe('medium')
  })
  it('risotto: fat, salt amber, saturates red, 6, Medium', () => {
    const r = rateRecipe(v({ fat: 14, saturates: 7, sugars: 16, salt: 1.4 }))!
    expect(r.levels.saturates).toBe('high')
    expect(r.score).toBe(6)
    expect(r.label).toBe('medium')
  })
  it('lasagne and pizza: energy amber, fat, saturates, salt red, 3, Rich', () => {
    const r = rateRecipe(v({ energyKcal: 700, fat: 25, saturates: 8, sugars: 16, salt: 2 }))!
    expect(r.levels).toMatchObject({ energy: 'medium', fat: 'high', saturates: 'high', salt: 'high' })
    expect(r.score).toBe(3)
    expect(r.label).toBe('rich')
  })
  it('per 100 g red and clamp at 0', () => {
    const r = rateRecipe(v({ energyKcal: 900, fat: 40, saturates: 15, sugars: 60, salt: 5, servingWeight: 150 }))!
    expect(r.score).toBe(0)
    expect(r.label).toBe('rich')
  })
})

const rating = (score: number, label: Rating['label']): Rating => ({
  levels: { energy: 'low', fat: 'low', saturates: 'low', sugars: 'low', salt: 'low' }, plus: { fibre: false, vegetables: false }, score, label,
})

describe('weekNutrition', () => {
  const days = (n: number): PlannedDay[] => Array.from({ length: n }, (_, i) => ({ weekday: i as PlannedDay['weekday'], status: 'planned', recipeId: `r${i}` }))
  const ratings = [rating(10, 'light'), rating(8, 'light'), rating(8, 'medium'), rating(6, 'medium'), rating(3, 'rich'), rating(3, 'rich')]
  it('averages the six §5 dinners to 6.3, Medium', () => {
    const w = weekNutrition({ days: days(6), recipeIdOf: (d) => d.recipeId, ratingOf: (id) => ratings[Number(id.slice(1))] })
    expect(w).toMatchObject({ score: 6.3, label: 'medium', labelled: 6, split: { light: 2, medium: 2, rich: 2 } })
  })
  it('needs three labelled dinners, skips skipped days, counts leftover days', () => {
    const ds = days(4)
    ds[0].status = 'skipped'
    ds[1] = { weekday: 1, status: 'planned', leftoverId: 'l' }
    const idOf = (d: PlannedDay) => d.recipeId ?? (d.leftoverId ? 'r1' : undefined)
    const w = weekNutrition({ days: ds, recipeIdOf: idOf, ratingOf: (id) => ratings[Number(id.slice(1))] })
    expect(w.labelled).toBe(3)
    expect(w.score).toBe(Math.round(((8 + 8 + 6) / 3) * 10) / 10)
    expect(weekNutrition({ days: days(2), recipeIdOf: (d) => d.recipeId, ratingOf: () => rating(5, 'medium') }).score).toBeUndefined()
  })
  it('labels by the rounded score', () => {
    const w = weekNutrition({ days: days(3), recipeIdOf: (d) => d.recipeId, ratingOf: () => rating(4, 'rich') })
    expect(w.label).toBe('rich')
    expect(weekNutrition({ days: days(3), recipeIdOf: (d) => d.recipeId, ratingOf: () => rating(8, 'light') }).label).toBe('light')
  })
})

describe('balanceChecks', () => {
  const facts = (o: Partial<NutritionFacts> = {}): NutritionFacts => ({
    ...v(), recipeId: 'x', vegetableGrams: 0, meatGrams: 0, fishGrams: 0, pulseGrams: 0, wholegrainGrams: 0, origin: 'calculated', coverage: 1, assumptions: [], ...o,
  })
  const days: PlannedDay[] = Array.from({ length: 6 }, (_, i) => ({ weekday: i as PlannedDay['weekday'], status: 'planned', recipeId: `r${i}` }))
  const run = (f: Partial<NutritionFacts>[], mains: string[], checksOff: never[] = []) =>
    Object.fromEntries(balanceChecks({
      days: days.slice(0, f.length), recipeIdOf: (d) => d.recipeId, checksOff,
      factsOf: (id) => facts(f[Number(id.slice(1))]),
      recipeOf: (id) => ({ tags: { mainIngredient: mains[Number(id.slice(1))] } }),
    }).map((c) => [c.check, c.met]))
  it('all met', () => {
    const r = run(
      [{ vegetableGrams: 200, fishGrams: 100, wholegrainGrams: 60 }, { vegetableGrams: 160, pulseGrams: 90, wholegrainGrams: 50 }, { vegetableGrams: 160, meatGrams: 150 }, { vegetableGrams: 160, meatGrams: 150 }],
      ['fish', 'lentils', 'chicken', 'beef'],
    )
    expect(r).toEqual({ vegetables: true, fish: true, pulses: true, meat: true, wholegrain: true, variety: true })
  })
  it('none met', () => {
    const r = run([{ meatGrams: 200 }, { meatGrams: 200 }, { meatGrams: 200 }], ['beef', 'beef', 'beef'])
    expect(r).toEqual({ vegetables: false, fish: false, pulses: false, meat: false, wholegrain: false, variety: false })
  })
  it('variety fails when one main ingredient repeats three times', () => {
    const r = run([{}, {}, {}, {}, {}], ['a', 'a', 'a', 'b', 'c'])
    expect(r.variety).toBe(false)
  })
  it('leaves switched-off checks out', () => {
    const out = balanceChecks({ days, recipeIdOf: (d) => d.recipeId, factsOf: () => facts(), recipeOf: () => undefined, checksOff: ['fish', 'meat'] })
    expect(out.map((c) => c.check)).toEqual(['vegetables', 'pulses', 'wholegrain', 'variety'])
  })
})

describe('display helpers', () => {
  it('rounds', () => {
    expect(roundEnergy(483)).toBe(480)
    expect(roundGrams(12.5)).toBe(13)
    expect(roundSalt(1.26)).toBe(1.3)
  })
  it('percent of reference intake', () => {
    expect(percentOfRI('energyKcal', 480)).toBe(24)
    expect(percentOfRI('salt', 1.5)).toBe(25)
  })
  it('picks the table', () => {
    expect(tableFor({}, 'de')).toBe('bls')
    expect(tableFor({}, 'en')).toBe('cofid')
    expect(tableFor({ table: 'usda' }, 'de')).toBe('usda')
  })
})
