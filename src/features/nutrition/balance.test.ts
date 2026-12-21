// The balance provider that the db week functions ask (src/App.tsx registers it): off means undefined; on reads the settings each call.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { DEFAULT_SETTINGS, SETTINGS_ID, type NutritionSettings } from '../../db/types'
import { loadBalanceInput } from './balance'

const set = (nutrition: Partial<NutritionSettings>) => db.settings.put({ ...DEFAULT_SETTINGS, id: SETTINGS_ID, nutrition: { ...DEFAULT_SETTINGS.nutrition, ...nutrition } })

describe('loadBalanceInput', () => {
  beforeEach(async () => {
    await Promise.all([db.settings.clear(), db.recipes.clear(), db.ingredientLines.clear(), db.leftovers.clear()])
  })

  it('is undefined while nutrition or balanced order is off, and follows a settings change', async () => {
    expect(await loadBalanceInput()).toBeUndefined()
    await set({ enabled: true, balancedOrder: false })
    expect(await loadBalanceInput()).toBeUndefined()
    await set({ enabled: true, balancedOrder: true })
    expect(await loadBalanceInput()).toBeDefined()
  })

  it('rates recipes with the same code as the screens and resolves a leftover day to its recipe', async () => {
    await set({ enabled: true, balancedOrder: true, checksOff: ['fish'] })
    await db.recipes.put({ id: 'r1', title: 'Dal', steps: [], servings: 4, sourceType: 'manual', tags: {}, userNutrition: { energyKcal: 400, fat: 5, saturates: 1, sugars: 4, salt: 0.5, servingWeight: 400 } })
    await db.leftovers.put({ id: 'l1', recipeId: 'r1', title: 'Dal' } as never)
    const b = (await loadBalanceInput())!
    expect(b.ratingOf('r1')?.label).toBe('light')
    expect(b.checksOff).toEqual(['fish'])
    expect(b.recipeIdOf({ weekday: 1, status: 'planned', leftoverId: 'l1' })).toBe('r1')
    expect(b.recipeIdOf({ weekday: 1, status: 'planned', recipeId: 'r1' })).toBe('r1')
    expect(b.recipeOf('r1')).toBeDefined()
  })
})
