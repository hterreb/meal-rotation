import { describe, expect, it } from 'vitest'
import type { IngredientLine, PantryItem, WeekPlan } from '../db/types'
import { buildShoppingList, groupByAisle, pantryCheckItems, plannedRecipeIds, toBringLines, type PlannedRecipe } from './shoppingList'

let n = 0
function line(recipeId: string, rawText: string, p: Partial<IngredientLine> = {}): IngredientLine {
  return { id: `l${n++}`, recipeId, rawText, ...p }
}
function pantry(itemId: string, state: PantryItem['state'] = 'in stock'): PantryItem {
  return { itemId, state, isStaple: false, source: 'manual', updatedAt: 0 }
}

const pasta: PlannedRecipe = {
  recipeId: 'r1',
  baseServings: 4,
  servings: 4,
  lines: [
    line('r1', '200 g spaghetti', { quantity: 200, unit: 'g', itemId: 'spaghetti' }),
    line('r1', '1 tin tomatoes', { quantity: 1, unit: 'tin', itemId: 'canned_tomatoes' }),
    line('r1', '2 tbsp olive oil', { quantity: 2, unit: 'tbsp', itemId: 'olive_oil' }),
    line('r1', '1 handful of unicorn dust', { quantity: 1 }),
  ],
}
const stew: PlannedRecipe = {
  recipeId: 'r2',
  baseServings: 4,
  servings: 2,
  lines: [
    line('r2', '400 g Dosentomaten', { quantity: 400, unit: 'g', itemId: 'canned_tomatoes' }),
    line('r2', '300 g Spaghetti', { quantity: 300, unit: 'g', itemId: 'spaghetti' }),
    line('r2', '1 handful of unicorn dust', { quantity: 1 }),
  ],
}

describe('plannedRecipeIds', () => {
  it('takes planned days only', () => {
    const plan: WeekPlan = {
      weekStart: '2026-12-21',
      days: [
        { weekday: 1, recipeId: 'a', status: 'planned' },
        { weekday: 2, recipeId: 'b', status: 'skipped' },
        { weekday: 3, status: 'planned' },
        { weekday: 4, recipeId: 'c', status: 'cooked' },
      ],
    }
    expect(plannedRecipeIds(plan)).toEqual(['a'])
  })
})

describe('buildShoppingList', () => {
  it('merges the same item across recipes, adds compatible units and scales per recipe', () => {
    const list = buildShoppingList([pasta, stew])
    const spag = list.find((l) => l.itemId === 'spaghetti')!
    expect(spag.amounts).toEqual([{ quantity: 350, unit: 'g' }]) // 200 + 300 * (2/4)
    expect(spag.recipeIds).toEqual(['r1', 'r2'])
  })
  it('keeps incompatible units side by side (1 tin + 400 g)', () => {
    const list = buildShoppingList([pasta, { ...stew, servings: 4 }])
    expect(list.find((l) => l.itemId === 'canned_tomatoes')!.amounts).toEqual([
      { quantity: 1, unit: 'tin' },
      { quantity: 400, unit: 'g' },
    ])
  })
  it('puts unmatched lines on the list as written and never drops them', () => {
    const list = buildShoppingList([pasta, stew])
    const dust = list.filter((l) => !l.itemId)
    expect(dust).toHaveLength(1)
    expect(dust[0].names.en).toBe('unicorn dust')
    expect(dust[0].recipeIds).toEqual(['r1', 'r2'])
    expect(dust[0].aisle).toBe('other')
    const total = list.length
    expect(total).toBe(4)
  })
  it('does not link a low-confidence match', () => {
    const r: PlannedRecipe = { recipeId: 'r', lines: [line('r', '1 milk', { quantity: 1, itemId: 'milk', matchConfidence: 0.4 })] }
    const list = buildShoppingList([r])
    expect(list[0].itemId).toBeUndefined()
    expect(list[0].names.en).toBe('milk')
  })
  it('leaves out items in stock but keeps items marked out and unknown to the pantry', () => {
    const list = buildShoppingList([pasta], [pantry('olive_oil'), pantry('spaghetti', 'out')])
    const ids = list.map((l) => l.itemId)
    expect(ids).not.toContain('olive_oil')
    expect(ids).toContain('spaghetti')
    expect(ids).toContain('canned_tomatoes')
  })
  it('counts a recipe planned twice twice', () => {
    const list = buildShoppingList([pasta, pasta])
    expect(list.find((l) => l.itemId === 'spaghetti')!.amounts).toEqual([{ quantity: 400, unit: 'g' }])
    expect(list.find((l) => l.itemId === 'spaghetti')!.recipeIds).toEqual(['r1'])
  })
  it('keeps an item without quantity and sorts in shop order', () => {
    const r: PlannedRecipe = {
      recipeId: 'r',
      lines: [
        line('r', 'salt', { itemId: 'salt' }),
        line('r', 'spinach', { itemId: 'spinach' }),
        line('r', '1 l milk', { quantity: 1, unit: 'l', itemId: 'milk' }),
      ],
    }
    const list = buildShoppingList([r])
    expect(list.map((l) => l.itemId)).toEqual(['spinach', 'milk', 'salt'])
    expect(list[2].amounts).toEqual([{}])
  })
  it('accepts user-created items outside the catalog', () => {
    const r: PlannedRecipe = { recipeId: 'r', lines: [line('r', '1 jar kimchi', { quantity: 1, unit: 'jar', itemId: 'custom-1' })] }
    const list = buildShoppingList([r], [], { extraItems: [{ id: 'custom-1', name: 'Kimchi', aisle: 'canned_jars', synonyms: [] }] })
    expect(list[0]).toMatchObject({ itemId: 'custom-1', aisle: 'canned_jars', names: { en: 'Kimchi' } })
  })
})

describe('groupByAisle', () => {
  it('groups in shop order with labels and drops empty aisles', () => {
    const groups = groupByAisle(buildShoppingList([pasta]), 'en')
    expect(groups.map((g) => g.aisle)).toEqual(['pasta_grains', 'canned_jars', 'oils_condiments', 'other'])
    expect(groups[0].label.de).toBe('Nudeln, Reis & Getreide')
  })
})

describe('pantryCheckItems', () => {
  it('lists only week ingredients the pantry has in stock', () => {
    const items = pantryCheckItems([pasta, stew], [pantry('olive_oil'), pantry('spaghetti', 'out'), pantry('milk')])
    expect(items.map((i) => i.itemId)).toEqual(['olive_oil'])
    expect(items[0].recipeIds).toEqual(['r1'])
  })
})

describe('toBringLines', () => {
  it('writes "item (amount unit)" in the list language with merged quantities', () => {
    const lines = buildShoppingList([pasta, { ...stew, servings: 4 }])
    expect(toBringLines(lines, 'en')).toEqual(expect.arrayContaining(['Spaghetti (500 g)', 'Olive oil (2 tbsp)']))
    const de = toBringLines(lines, 'de')
    expect(de).toEqual(expect.arrayContaining(['Spaghetti (500 g)', 'Olivenöl (2 EL)', 'Dosentomaten (1 Dose + 400 g)']))
    expect(de).toContain('unicorn dust (2)') // 1 + 1 merged, unmatched text kept as written
  })
  it('writes the bare name when there is no quantity and uses a decimal comma in German', () => {
    const r: PlannedRecipe = {
      recipeId: 'r',
      lines: [
        line('r', 'salt', { itemId: 'salt' }),
        line('r', '500 ml milk', { quantity: 500, unit: 'ml', itemId: 'milk' }),
        line('r', '1 l milk', { quantity: 1, unit: 'l', itemId: 'milk' }),
      ],
    }
    const out = toBringLines(buildShoppingList([r]), 'de')
    expect(out).toContain('Salz')
    expect(out).toContain('Milch (1,5 l)')
  })
})
