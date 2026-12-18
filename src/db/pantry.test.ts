import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { CATALOG } from '../domain/catalog'
import { addItem, applyScan, markBought, seedStaples, setItemState } from './pantry'

const state = async (id: string) => (await db.pantryItems.get(id))?.state

beforeEach(async () => {
  await db.pantryItems.clear()
  await db.pantryScans.clear()
  await db.items.clear()
})

describe('pantry rules', () => {
  it('seeds every catalog staple as in stock', async () => {
    await seedStaples()
    const staples = CATALOG.filter((c) => c.staple)
    expect(staples.length).toBeGreaterThan(5)
    expect(await db.pantryItems.count()).toBe(staples.length)
    const row = await db.pantryItems.get(staples[0].id)
    expect(row).toMatchObject({ state: 'in stock', isStaple: true, source: 'staple' })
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
