import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { CATALOG, COMMON_STAPLES } from '../domain/catalog'
import { addItem, applyScan, findOrCreateItem, markBought, removeItem, seedStaples, setItemState } from './pantry'

const state = async (id: string) => (await db.pantryItems.get(id))?.state

beforeEach(async () => {
  await db.pantryItems.clear()
  await db.pantryScans.clear()
  await db.items.clear()
  await db.ingredientLines.clear()
  await db.linkOverrides.clear()
  await db.shoppingLists.clear()
})

describe('pantry rules', () => {
  it('seeds the common staples as in stock, and leaves out the unusual ones', async () => {
    await seedStaples()
    expect((await db.pantryItems.toArray()).map((r) => r.itemId).sort()).toEqual([...COMMON_STAPLES].sort())
    expect(await db.pantryItems.get('salt')).toMatchObject({ state: 'in stock', isStaple: true, source: 'staple' })
    const staples = CATALOG.filter((c) => c.staple).map((c) => c.id)
    expect(staples).toEqual(expect.arrayContaining([...COMMON_STAPLES, 'lard']))
    expect(COMMON_STAPLES).not.toContain('lard')
  })

  it('removes a catalog item, and Undo brings it back as it was', async () => {
    await setItemState('milk', 'out')
    const undo = await removeItem('milk')
    expect(await db.pantryItems.count()).toBe(0)
    await undo()
    expect(await state('milk')).toBe('out')
  })

  it('removes a typing error for good, and Undo brings it back', async () => {
    const id = await addItem('Xyzzy sauec')
    const undo = await removeItem(id)
    expect([await db.pantryItems.count(), await db.items.count()]).toEqual([0, 0])
    await undo()
    expect(await state(id)).toBe('in stock')
    expect((await db.items.get(id))?.name).toBe('Xyzzy sauec')
  })

  it('keeps the own item when a recipe, a correction or a list uses it', async () => {
    const uses = [
      (itemId: string) => db.ingredientLines.put({ id: 'l', recipeId: 'r', rawText: 'x', itemId }),
      (itemId: string) => db.linkOverrides.put({ key: 'x', itemId, updatedAt: 1 }),
      (itemId: string) => db.shoppingLists.put({ weekStart: '2026-12-14', lines: [{ key: itemId, itemId, amounts: [], checked: false, origin: 'manual', recipeIds: [] }] }),
    ]
    for (const [i, use] of uses.entries()) {
      const id = await addItem(`Plugh ${'abc'[i]}`)
      await use(id)
      await removeItem(id)
      expect(await db.pantryItems.get(id)).toBeUndefined()
      expect(await db.items.get(id)).toBeDefined()
    }
  })

  it('a name typed in the scan review uses the catalog first and touches no pantry row', async () => {
    expect(await findOrCreateItem('tomatoes')).toBe('tomato')
    expect([await db.pantryItems.count(), await db.items.count()]).toEqual([0, 0])
  })

  it('a staple marked out stays out when seeded again', async () => {
    await seedStaples(['salt'])
    await setItemState('salt', 'out', 'manual')
    await seedStaples(['salt'])
    expect(await state('salt')).toBe('out')
  })

  it('seeds only the given ids', async () => {
    await seedStaples(['salt', 'flour'])
    expect(await db.pantryItems.count()).toBe(2)
  })

  it('scan only adds: confirmed go in stock, nothing is set out', async () => {
    await setItemState('milk', 'out')
    await setItemState('butter', 'in stock')
    const scan = await applyScan(['milk', 'tomato'], {
      photoCount: 2,
      finds: [
        { itemId: 'milk', confidence: 0.95 },
        { itemId: 'tomato', confidence: 0.9 },
        { itemId: 'egg', confidence: 0.4 },
      ],
    })
    expect(await state('milk')).toBe('in stock')
    expect(await state('tomato')).toBe('in stock')
    expect(await state('butter')).toBe('in stock')
    expect(await db.pantryItems.get('egg')).toBeUndefined()
    expect(scan.finds.map((f) => f.confirmed)).toEqual([true, true, false])
    expect(await db.pantryScans.count()).toBe(1)
    expect((await db.pantryScans.toArray())[0].photoCount).toBe(2)
  })

  it('an empty confirmation changes no pantry row', async () => {
    await setItemState('milk', 'out')
    await applyScan([], { photoCount: 1, finds: [{ itemId: 'milk', confidence: 0.9 }] })
    expect(await state('milk')).toBe('out')
  })

  it('markBought sets items in stock', async () => {
    await setItemState('milk', 'out')
    await markBought(['milk', 'egg'])
    expect(await state('milk')).toBe('in stock')
    expect(await state('egg')).toBe('in stock')
  })

  it('addItem takes a catalog id, matches a name, or creates an own item once', async () => {
    expect(await addItem('milk')).toBe('milk')
    const viaName = await addItem('Tomaten')
    expect(CATALOG.some((c) => c.id === viaName)).toBe(true)
    const own = await addItem('Dragon fruit chips')
    expect(own.startsWith('own-')).toBe(true)
    expect(await db.items.get(own)).toMatchObject({ name: 'Dragon fruit chips', aisle: 'other' })
    expect(await addItem('dragon fruit chips')).toBe(own)
    expect(await state(own)).toBe('in stock')
  })
})
