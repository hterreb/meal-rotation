import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { linkKey, linkLine, loadOverrides, setLinkOverride } from './links'

beforeEach(async () => {
  await db.linkOverrides.clear()
  await db.ingredientLines.clear()
})

describe('link overrides', () => {
  it('normalises the key', () => {
    expect(linkKey('  Crème  Fraîche ')).toBe('creme fraiche')
  })
  it('override wins over the matcher, null means unlinked', async () => {
    expect(linkLine('milk', undefined, new Map()).itemId).toBe('milk')
    await setLinkOverride('Milk', null)
    const o = await loadOverrides()
    const r = linkLine('milk', undefined, o)
    expect(r.overridden).toBe(true)
    expect(r.itemId).toBeUndefined()
    await setLinkOverride('milk', 'tomato')
    expect(linkLine('MILK', undefined, await loadOverrides()).itemId).toBe('tomato')
  })
  it('updates every line with the same text in all recipes', async () => {
    await db.ingredientLines.bulkPut([
      { id: 'a-0', recipeId: 'a', rawText: '1 foo', itemText: 'foo' },
      { id: 'b-0', recipeId: 'b', rawText: '2 Foo', itemText: 'Foo', itemId: 'milk' },
      { id: 'b-1', recipeId: 'b', rawText: 'bar', itemText: 'bar' },
    ])
    expect(await setLinkOverride('foo', 'tomato')).toBe(2)
    expect((await db.ingredientLines.get('a-0'))?.itemId).toBe('tomato')
    expect((await db.ingredientLines.get('b-0'))?.itemId).toBe('tomato')
    expect((await db.ingredientLines.get('b-1'))?.itemId).toBeUndefined()
    await setLinkOverride('foo', null)
    expect((await db.ingredientLines.get('b-0'))?.itemId).toBeUndefined()
  })
})

describe('tin, jar and fresh corrections (N19)', () => {
  const tin = { unit: 'tin' }
  const grams = { unit: 'g' }

  it('a correction for a tin line leaves the fresh item alone, and the reverse', async () => {
    await db.ingredientLines.bulkPut([
      { id: 'a-0', recipeId: 'a', rawText: '1 Dose Tomaten', itemText: 'Tomaten', unit: 'tin', itemId: 'canned_tomatoes' },
      { id: 'b-0', recipeId: 'b', rawText: '500 g Tomaten', itemText: 'Tomaten', unit: 'g', itemId: 'tomato' },
    ])
    expect(await setLinkOverride('Tomaten', 'passata', tin)).toBe(1)
    expect((await db.ingredientLines.get('b-0'))?.itemId).toBe('tomato')
    let o = await loadOverrides()
    expect(linkLine('Tomaten', tin, o).itemId).toBe('passata')
    expect(linkLine('Tomaten', grams, o)).toMatchObject({ itemId: 'tomato', overridden: false })
    expect(await setLinkOverride('Tomaten', 'cherry_tomato', grams)).toBe(1)
    o = await loadOverrides()
    expect(linkLine('Tomaten', grams, o).itemId).toBe('cherry_tomato')
    expect(linkLine('Tomaten', tin, o).itemId).toBe('passata')
    expect((await db.ingredientLines.get('a-0'))?.itemId).toBe('passata')
  })

  it('an old stored correction still works, until a newer one', async () => {
    await db.linkOverrides.put({ key: 'tomaten', itemId: 'passata', updatedAt: 1 })
    let o = await loadOverrides()
    expect(linkLine('Tomaten', tin, o).itemId).toBe('passata')
    expect(linkLine('Tomaten', grams, o).itemId).toBe('passata')
    await setLinkOverride('Tomaten', 'tomato', grams)
    o = await loadOverrides()
    expect(linkLine('Tomaten', grams, o).itemId).toBe('tomato')
    expect(linkLine('Tomaten', tin, o).itemId).toBe('passata')
  })
})
