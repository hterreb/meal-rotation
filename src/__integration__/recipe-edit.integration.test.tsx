// Editing a recipe: the editor knows only some fields, so the save keeps the rest of the stored row (audit N2).
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import type { Recipe } from '../db/types'
import { draftFromRecipe } from '../features/recipes/draft'
import { saveDraft } from '../features/recipes/save'

const STORED: Recipe = {
  id: 'r1',
  title: 'Mushroom risoto',
  image: new Blob(['x']),
  servings: 4,
  steps: ['Stir.'],
  totalTime: 35,
  sourceUrl: 'https://cook.example/risotto',
  sourceType: 'url',
  tags: { cuisine: 'Italian', effort: 'normal' },
  freezable: 'no',
  keepsAtRoomTemp: false,
  roomTempDays: 2,
  containsCookedRice: true,
  storageNote: 'Loses texture in the freezer.',
  statedNutrition: { energyKcal: 500, fat: 10, saturates: 4, sugars: 3, salt: 1 },
  userNutrition: { salt: 0.5 },
}

async function edit(change: (d: ReturnType<typeof draftFromRecipe>) => void): Promise<Recipe> {
  await db.recipes.put(STORED)
  const draft = draftFromRecipe((await db.recipes.get('r1'))!, [], 'en')
  change(draft)
  await saveDraft(draft, 'en')
  return (await db.recipes.get('r1'))!
}

describe('recipe edit round trip', () => {
  it('a corrected title keeps every other stored field', async () => {
    const out = await edit((d) => (d.title = 'Mushroom risotto'))
    const { image, ...rest } = out
    const { image: stored, ...expected } = STORED
    expect(rest).toEqual({ ...expected, title: 'Mushroom risotto' })
    expect(image === undefined).toBe(stored === undefined)
  })

  it('a field the editor does not know yet is kept', async () => {
    await db.recipes.put({ ...STORED, id: 'r2', futureField: 7 } as Recipe)
    await saveDraft(draftFromRecipe((await db.recipes.get('r2'))!, [], 'en'), 'en')
    expect(await db.recipes.get('r2')).toHaveProperty('futureField', 7)
  })

  it('fields the editor can clear are cleared', async () => {
    const out = await edit((d) => Object.assign(d, { image: undefined, servings: '', time: '', sourceUrl: '', steps: '', tags: {} }))
    for (const k of ['image', 'servings', 'totalTime', 'sourceUrl'] as const) expect(out).not.toHaveProperty(k)
    expect(out.steps).toEqual([])
    expect(out.tags).toEqual({})
    expect(out.containsCookedRice).toBe(true)
  })
})
