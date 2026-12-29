import { describe, expect, it } from 'vitest'
import type { IngredientLine, NutritionFacts, NutritionValues, PlannedDay, Recipe } from '../db/types'
import {
  balanceChecks, calculateNutrition, lineGrams, nutritionFacts, percentOfRI, rateRecipe, roundEnergy, roundGrams, roundSalt,
  tableFor, weekNutrition, type NutritionData, type Rating,
} from './nutrition'
import { parseIngredientLine } from './ingredients'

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
    orange_juice: { group: 'fruit', juice: true },
    tomato_paste: { group: 'vegetable' },
    passata: { group: 'vegetable' },
  },
  table: {
    items: {
      onion: { v: [40, 0.1, 0, 9, 4, 1.7, 1, 0] },
      olive_oil: { v: [900, 100, 14, 0, 0, 0, 0, 0] },
      pasta: { v: [350, 2, 0.5, 70, 3, 3, 12, 0.02] },
      lentils: { v: [300, 1, 0.1, 50, 2, 10, 24, null] },
      chicken: { v: [120, 2, 0.5, 0, 0, 0, 22, 0.2] },
      prepared_stock: { v: [2, 0, 0, 0, 0, 0, 0.1, 0.6] },
      salt: { v: [0, 0, 0, 0, 0, 0, 0, 98] },
      orange_juice: { v: [45, 0, 0, 10, 9, 0, 0.5, 0] },
      tomato_paste: { v: [100, 0, 0, 20, 12, 4, 4, 0.1] },
      passata: { v: [30, 0, 0, 5, 4, 1, 1, 0.1] },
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
    expect(lineGrams({ rawText: 'chilli, optional' }).note).toBe('notCounted')
    expect(lineGrams({ rawText: '1 onion', quantity: 1 }).note).toBe('noWeight')
    expect(lineGrams({ rawText: '1 tin tomatoes', quantity: 1, unit: 'tin' }, { units: {} }).note).toBe('noWeight')
  })
  it('counts a line with an amount, also "to taste" or "for serving" (audit N20)', () => {
    expect(lineGrams({ rawText: '2 tbsp olive oil, plus extra for serving', quantity: 2, unit: 'tbsp' }).grams).toBe(30)
    expect(lineGrams({ rawText: '1 TL Salz nach Geschmack', quantity: 1, unit: 'tsp' }).grams).toBe(5)
    expect(lineGrams({ rawText: '100 g Käse, optional', quantity: 100, unit: 'g' }).grams).toBe(100)
    expect(lineGrams({ rawText: 'olive oil, for serving', itemId: 'olive_oil' }).note).toBe('notCounted')
  })
  it('gives the same grams whether the clove is the unit or part of the name (audit N17)', () => {
    const units = { units: { clove: 5, piece: 40 } }
    for (const raw of ['2 Knoblauchzehen', '2 garlic cloves', '2 cloves garlic']) {
      const { quantity, unit, item } = parseIngredientLine(raw)
      expect(lineGrams({ rawText: raw, quantity, unit, itemText: item }, units).grams).toBe(10)
    }
  })
  it('takes a weight from the note over a count', () => {
    expect(lineGrams({ rawText: '', quantity: 8, itemText: 'chicken thighs', note: 'about 800g' }, { units: { piece: 120 } }).grams).toBe(800)
    expect(lineGrams({ rawText: '', quantity: 1, unit: 'tin', itemText: 'Kokosmilch', note: 'ca. 400 g' }, { units: { tin: 400 } }).grams).toBe(400)
    expect(lineGrams({ rawText: '', quantity: 2, itemText: 'Zucchini', note: 'à 200 g' }).grams).toBe(400)
    expect(lineGrams({ rawText: '', quantity: 200, unit: 'g', itemText: 'beef', note: 'about 1 kg raw' }).grams).toBe(200)
  })

  it('reads a weight range and "each" anywhere in the note', () => {
    expect(lineGrams({ rawText: '', quantity: 4, itemText: 'chicken breasts', note: ', 150 - 180g / 5 - 6 oz each (Note 1)' }).grams).toBe(660)
    expect(lineGrams({ rawText: '', quantity: 2, itemText: 'Flammkuchenteig', unit: 'piece', note: 'je 260g' }).grams).toBe(520)
  })

  it('takes the middle of a range at the start of the line', () => {
    expect(lineGrams({ rawText: '4-6 Hähnchenkeulen', quantity: 6, itemText: 'Hähnchenkeulen' }, { units: { piece: 110 } }).grams).toBe(550)
    expect(lineGrams({ rawText: '1.5 - 1.8kg lamb leg', quantity: 1.8, unit: 'kg', itemText: 'lamb leg' }).grams).toBeCloseTo(1650)
    expect(lineGrams({ rawText: '14-ounce can diced tomatoes', quantity: 397, unit: 'g', itemText: 'can diced tomatoes' }).grams).toBe(397)
    expect(lineGrams({ rawText: '4 to 5 pounds beef brisket', quantity: 2268, unit: 'g', itemText: 'beef brisket' }).grams).toBeCloseTo(2041.2)
  })

  it('counts a weighed bone-in cut at its edible share, a piece weight as it is', () => {
    expect(lineGrams({ rawText: '2 kg bone-in leg of lamb', quantity: 2, unit: 'kg', itemText: 'bone-in leg of lamb' }).grams).toBe(1500)
    expect(lineGrams({ rawText: '600 g Kasseler (ohne Knochen)', quantity: 600, unit: 'g', itemText: 'Kasseler' }).grams).toBe(600)
    expect(lineGrams({ rawText: '4 bone-in chicken thighs', quantity: 4, itemText: 'bone-in chicken thighs' }, { units: { piece: 110 } }).grams).toBe(440)
    expect(lineGrams({ rawText: '1 6-bone pork loin rack', quantity: 1, itemText: '6-bone pork loin rack' }, { units: { piece: 400, bone: 190 } }).grams).toBe(1140)
  })
  it('reads ounces, pounds and fractions in the note; a size in front or "ca." after "à" is per piece', () => {
    const oz = (quantity: number, note: string, rawText = '') => lineGrams({ rawText, quantity, itemText: 'x', note }, { units: { piece: 100 } }).grams
    expect(oz(1, '15-ounce can')).toBeCloseTo(425.25)
    expect(oz(2, '6-ounce, chicken or regular flavor')).toBeCloseTo(340.2)
    expect(oz(4, '6-oz')).toBeCloseTo(680.4)
    expect(oz(4, '6 ounces each', '4 bone-in pork loin chops (6 ounces each)')).toBeCloseTo(510.3)
    expect(oz(1, '4 to 5 pounds, trimmed')).toBeCloseTo(2041.2)
    expect(oz(4, 'about 1-1/2 pounds')).toBeCloseTo(680.4)
    expect(oz(2, '1/2 lb')).toBeCloseTo(226.8)
    expect(oz(4, 'à ca. 200 g')).toBe(800)
    expect(oz(8, 'about 800g')).toBe(800)
  })
  it('scales a piece by a size word before the item', () => {
    const potato = { units: { piece: 150 } }
    expect(lineGrams({ rawText: '4 new potatoes thinly sliced', quantity: 4 }, potato).grams).toBeCloseTo(210)
    expect(lineGrams({ rawText: '1 kleine Zwiebel', quantity: 1 }, potato).grams).toBeCloseTo(97.5)
    expect(lineGrams({ rawText: '1 large sweet potato', quantity: 1 }, potato).grams).toBeCloseTo(225)
    expect(lineGrams({ rawText: '1 m.-große Zwiebel', quantity: 1 }, potato).grams).toBe(150)
    expect(lineGrams({ rawText: '2 potatoes (large)', quantity: 2 }, potato).grams).toBe(300)
  })
  it('reads a unit named in the item text', () => {
    expect(lineGrams({ rawText: '', quantity: 6, itemText: 'garlic cloves' }, { units: { clove: 5, piece: 40 } }).grams).toBe(30)
    expect(lineGrams({ rawText: '', quantity: 2, itemText: 'Knoblauchzehen' }, { units: { clove: 5, piece: 40 } }).grams).toBe(10)
    expect(lineGrams({ rawText: '', quantity: 1, itemText: 'garlic bulb' }, { units: { clove: 5, piece: 40 } }).grams).toBe(40)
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
    expect(c.servingWeight).toBeCloseTo((500 + 220 + 500 + 1) / 2)
    expect(c.wholegrainGrams).toBe(250)
    expect(c.vegetableGrams).toBe(110)
    expect(c.coverage).toBe(1)
    // Salt to taste: 0.5 g per serving (expert review Q11).
    expect(c.saltAssumed).toBe(true)
    expect(c.values.salt).toBeCloseTo((200 * 0.0002 + 1 * 0.98) / 2)
    expect(c.notes).toEqual([{ lineId: '5', kind: 'assumed', grams: 1 }])
  })
  it('counts a pulse weighed by its can at the drained share', () => {
    const withBeans = { ...data, items: { ...data.items, beans: { group: 'pulse' as const, units: { tin: 240 } } }, table: { items: { ...data.table.items, beans: { v: [100, 1, 0, 15, 1, 5, 7, 0] } } } }
    const can = (rawText: string) => calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'beans', rawText, quantity: 400, unit: 'g' })], withBeans)!.values.energyKcal
    expect(can('400g can kidney beans, drained')).toBeCloseTo(240)
    expect(can('400 g Bohnen aus der Dose (Abtropfgewicht)')).toBeCloseTo(400)
    expect(can('400 g kidney beans')).toBeCloseTo(400)
  })
  it('counts a cooked staple at its dry weight', () => {
    const c = calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'pasta', itemText: 'cooked pasta', quantity: 250, unit: 'g' })], data)!
    expect(c.values.energyKcal).toBeCloseTo(350)
    expect(c.servingWeight).toBeCloseTo(250)
    const raw = calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'pasta', itemText: 'uncooked pasta', quantity: 100, unit: 'g' })], data)!
    expect(raw.values.energyKcal).toBeCloseTo(350)
  })

  it('counts a staple sold cooked at cooked weight unless the line says dried', () => {
    const udon = { ...data, items: { ...data.items, pasta: { group: 'wholegrain' as const, cooked: 2.5, precooked: true as const } } }
    const packed = calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'pasta', itemText: 'Udon-Nudeln', quantity: 250, unit: 'g' })], udon)!
    expect(packed.values.energyKcal).toBeCloseTo(350)
    const dried = calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'pasta', itemText: 'dried udon noodles', quantity: 100, unit: 'g' })], udon)!
    expect(dried.values.energyKcal).toBeCloseTo(350)
  })
  it('counts deep-frying oil at an absorbed share, a little oil in full', () => {
    const fry = calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'olive_oil', itemText: 'neutrales Öl', rawText: 'ca. 200 ml neutrales Öl zum Ausbacken', quantity: 200, unit: 'ml' })], data)!
    expect(fry.values.energyKcal).toBeCloseTo(200 * 0.92 * 0.15 * 9)
    expect(fry.notes).toEqual([expect.objectContaining({ lineId: '1', kind: 'assumed' })])
    const pan = calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'olive_oil', itemText: 'oil', rawText: '2 tbsp oil for frying', quantity: 2, unit: 'tbsp' })], data)!
    expect(pan.values.energyKcal).toBeCloseTo(2 * 15 * 0.92 * 9)
  })

  it('uses the lean table entry for lean mince, the regular one for 80/20', () => {
    const mince = { ...data, items: { ...data.items, minced_beef: { group: 'meat' as const } }, table: { items: { ...data.table.items, minced_beef: { v: [225, 16, 7, 0, 0, 0, 20, 0.2] } } }, fallback: { items: { minced_beef_lean: { v: [130, 4, 2, 0, 0, 0, 22, 0.2] } } } }
    const kcal = (rawText: string) => calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'minced_beef', rawText, quantity: 100, unit: 'g' })], mince)!.values.energyKcal
    for (const lean of ['100 g lean ground beef', '100 g extra-lean beef mince', '100 g mageres Rinderhack', '100 g Tatar', '100 g ground beef (93/7)', '100 g ground beef, 90% lean']) expect(kcal(lean), lean).toBe(130)
    for (const regular of ['100 g ground beef', '100 g ground beef (80/20)', '100 g Ground beef (80–85% lean works best)', '100 g Rinderhackfleisch (oder Tatar)']) expect(kcal(regular), regular).toBe(225)
    // No lean entry for the item: the regular one.
    expect(calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'chicken', rawText: '100 g lean chicken', quantity: 100, unit: 'g' })], mince)!.values.energyKcal).toBe(120)
  })

  it('counts juice towards vegetables up to 80 g per serving', () => {
    const c = calculateNutrition(recipe, [
      line({ id: '1', itemId: 'orange_juice', quantity: 400, unit: 'ml' }),
      line({ id: '2', itemId: 'onion', quantity: 1 }),
    ], data)!
    expect(c.vegetableGrams).toBe(80 + 55)
    expect(c.saltAssumed).toBe(false)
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
  it('counts a US cup or can of tomato puree as passata, a spoon of tomato purée as paste', () => {
    const kcal = (rawText: string, quantity: number) =>
      calculateNutrition({ servings: 1 }, [line({ id: '1', itemId: 'tomato_paste', rawText, quantity, unit: 'g' })], data)!.values.energyKcal
    expect(kcal('14 ounces tomato puree', 397)).toBeCloseTo(119.1)
    expect(kcal('2 tbsp tomato purée', 34)).toBeCloseTo(34)
  })
  it('counts unmatched weight as uncovered and leaves weightless lines out', () => {
    const c = calculateNutrition(recipe, [
      line({ id: '1', itemId: 'chicken', quantity: 300, unit: 'g' }),
      line({ id: '2', itemId: 'mystery', quantity: 100, unit: 'g' }),
      line({ id: '3', itemText: 'fresh herbs' }),
    ], data)!
    expect(c.coverage).toBeCloseTo(0.75)
    expect(c.meatGrams).toBe(150)
    // The weighed line without table values is named too: it is what pulls the coverage down.
    expect(c.notes).toEqual([{ lineId: '2', kind: 'unmatched', grams: 100 }, { lineId: '3', kind: 'unmatched' }])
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
    expect(nutritionFacts(rec(), [line({ id: '1', itemId: 'mystery', quantity: 100, unit: 'g' })], data)).toEqual({
      status: 'notEnoughData', notes: [{ lineId: '1', kind: 'unmatched', grams: 100 }],
    })
    // 75% matched is enough from 70% (expert review Q10).
    const most = [line({ id: '1', itemId: 'chicken', quantity: 300, unit: 'g' }), line({ id: '2', itemId: 'mystery', quantity: 100, unit: 'g' })]
    expect(nutritionFacts(rec(), most, data).status).toBe('ok')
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

  it('asks to check the servings above 1,500 kcal per calculated serving only', () => {
    const facts = (servings: number, o: Partial<Recipe> = {}) => {
      const r = nutritionFacts({ id: 'r', servings, ...o }, [line({ id: '1', itemId: 'olive_oil', quantity: 180, unit: 'g' })], data)
      return r.status === 'ok' ? r.facts : undefined
    }
    expect(facts(1)?.checkServings).toBe(true) // 1,620 kcal
    expect(facts(2)?.checkServings).toBeUndefined() // 810 kcal
    // The recipe's own values are shown: nothing to check.
    expect(facts(1, { statedNutrition: { energyKcal: 1600, fat: 1, saturates: 1, sugars: 1, salt: 1 } })?.checkServings).toBeUndefined()
  })
})

// 400 g servings, per 100 g only (expert review Q1): fat amber 12..70 g; saturates amber 6..20 g; sugars amber 20..90 g; salt amber 1.2..6 g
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
  it('lemon chicken: 25 g fat is amber per 100 g, no per-serving red, 9, Light', () => {
    const r = rateRecipe(v({ fat: 25, saturates: 4, sugars: 16, salt: 1 }))!
    expect(r.levels.fat).toBe('medium')
    expect(r.score).toBe(9)
    expect(r.label).toBe('light')
  })
  it('risotto: fat, saturates, salt amber, 7, Medium', () => {
    const r = rateRecipe(v({ fat: 14, saturates: 7, sugars: 16, salt: 1.4 }))!
    expect(r.levels).toMatchObject({ fat: 'medium', saturates: 'medium', salt: 'medium', sugars: 'low' })
    expect(r.score).toBe(7)
    expect(r.label).toBe('medium')
  })
  it('lasagne: energy, fat, saturates, salt amber, 6, Medium', () => {
    const r = rateRecipe(v({ energyKcal: 700, fat: 25, saturates: 8, sugars: 16, salt: 2 }))!
    expect(r.levels).toMatchObject({ energy: 'medium', fat: 'medium', saturates: 'medium', salt: 'medium' })
    expect(r.score).toBe(6)
    expect(r.label).toBe('medium')
  })
  it('pizza: energy and saturates red, fat and salt amber, 4, Rich', () => {
    const r = rateRecipe(v({ energyKcal: 850, fat: 30, saturates: 16, sugars: 10, salt: 4.2, servingWeight: 300 }))!
    expect(r.levels).toMatchObject({ energy: 'high', fat: 'medium', saturates: 'high', sugars: 'low', salt: 'medium' })
    expect(r.score).toBe(4)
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
  const ratings = [rating(10, 'light'), rating(8, 'light'), rating(9, 'light'), rating(7, 'medium'), rating(6, 'medium'), rating(4, 'rich')]
  it('averages the six §5 dinners to 7.3, Medium', () => {
    const w = weekNutrition({ days: days(6), recipeIdOf: (d) => d.recipeId, ratingOf: (id) => ratings[Number(id.slice(1))] })
    expect(w).toMatchObject({ score: 7.3, label: 'medium', labelled: 6, split: { light: 3, medium: 2, rich: 1 } })
  })
  it('needs three labelled dinners, skips skipped days, counts leftover days', () => {
    const ds = days(4)
    ds[0].status = 'skipped'
    ds[1] = { weekday: 1, status: 'planned', leftoverId: 'l' }
    const idOf = (d: PlannedDay) => d.recipeId ?? (d.leftoverId ? 'r1' : undefined)
    const w = weekNutrition({ days: ds, recipeIdOf: idOf, ratingOf: (id) => ratings[Number(id.slice(1))] })
    expect(w.labelled).toBe(3)
    expect(w.score).toBe(Math.round(((8 + 9 + 7) / 3) * 10) / 10)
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
