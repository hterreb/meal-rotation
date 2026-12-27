import { describe, expect, it } from 'vitest'
import { draftFromImported, draftFromRecipe, emptyDraft, hasUnsavedWork, lineText, parseNum, toLines, toRecipe, withQty, withServings } from './draft'

const imported = { title: 'Pasta', servings: 4, ingredients: ['200 g spaghetti', '2 tbsp olive oil, extra virgin', 'salt'], steps: ['Boil.', 'Eat.'], tags: {} }

describe('parseNum', () => {
  it('reads decimal comma and fractions', () => {
    expect([parseNum('1,5'), parseNum('1/2'), parseNum(''), parseNum('abc')]).toEqual([1.5, 0.5, undefined, undefined])
  })
})

describe('draft scaling', () => {
  it('scales from the base amount and does not drift', () => {
    let d = draftFromImported(imported, { sourceType: 'manual' }, 'en')
    d = withServings(d, '8', 'en')
    expect(d.lines[0].qty).toBe('400')
    d = withServings(d, '1', 'en')
    d = withServings(d, '12', 'en')
    expect(d.lines[0].qty).toBe('600')
  })
  it('a typed amount becomes the new base', () => {
    let d = draftFromImported(imported, { sourceType: 'manual' }, 'en')
    d = withQty(d, d.lines[0].key, '100')
    d = withServings(d, '8', 'en')
    expect(d.lines[0].qty).toBe('200')
  })
})

describe('toLines', () => {
  it('keeps the original raw text while the fields are unchanged and an unparsed line as item', () => {
    const d = draftFromImported(imported, { sourceType: 'manual' }, 'en')
    const lines = toLines(d, 'r1', () => 'id')
    expect(lines[0]).toMatchObject({ rawText: '200 g spaghetti', itemText: 'spaghetti', quantity: 200, unit: 'g' })
    expect(lines[2]).toMatchObject({ rawText: 'salt', itemText: 'salt' })
    expect(lines[2].quantity).toBeUndefined()
  })
  it('rebuilds the raw text after an edit', () => {
    let d = draftFromImported(imported, { sourceType: 'manual' }, 'en')
    d = withServings(d, '8', 'en')
    expect(toLines(d, 'r1', () => 'id')[0].rawText).toBe('400 g spaghetti')
  })
  it('reads a typed "1,000" as thousands before g and ml, and as a decimal elsewhere', () => {
    const typed = (qty: string, unit: string) => {
      const d = draftFromImported(imported, { sourceType: 'manual' }, 'en')
      d.lines[0].unit = unit
      return toLines(withQty(d, d.lines[0].key, qty), 'r1', () => 'id')[0].quantity
    }
    expect([typed('1,000', 'g'), typed('1.500', 'ml'), typed('1,250', 'kg'), typed('1,5', 'g')]).toEqual([1000, 1500, 1.25, 1.5])
  })
})

describe('stated nutrition', () => {
  const nutrition = { energyKcal: 480, fat: 18, saturates: 4, sugars: 9, salt: 2 }
  it('goes from the imported recipe through the draft to the saved recipe', () => {
    const d = draftFromImported({ ...imported, nutrition }, { sourceType: 'url' }, 'en')
    expect(d.statedNutrition).toEqual(nutrition)
    expect(toRecipe(d, 'r1').statedNutrition).toEqual(nutrition)
    expect(toRecipe(draftFromImported(imported, { sourceType: 'url' }, 'en'), 'r1').statedNutrition).toBeUndefined()
  })
  it('survives an edit of a stored recipe', () => {
    const rec = toRecipe(draftFromImported({ ...imported, nutrition }, { sourceType: 'url' }, 'en'), 'r1')
    expect(toRecipe(draftFromRecipe(rec, [], 'en'), 'r1').statedNutrition).toEqual(nutrition)
    const typed = toRecipe(draftFromRecipe({ ...rec, userNutrition: { fat: 9 } }, [], 'en'), 'r1')
    expect(typed.userNutrition).toEqual({ fat: 9 })
  })
})

describe('lineText', () => {
  it('scales stored lines for display', () => {
    const d = draftFromImported(imported, { sourceType: 'manual' }, 'en')
    const l = toLines(d, 'r1', () => 'id')[1]
    expect(lineText(l, 4, 2, 'en')).toBe('1 tbsp olive oil, extra virgin')
  })
})

describe('ingredient section headings', () => {
  it('become the group of the following lines and are not lines', () => {
    const d = draftFromImported({ ...imported, ingredients: ['200 g flour', 'Für die Soße:', '1 EL Öl', 'Salz'] }, { sourceType: 'picture' }, 'de')
    expect(d.lines.map((l) => [l.item, l.group])).toEqual([['flour', undefined], ['Öl', 'Für die Soße'], ['Salz', 'Für die Soße']])
    const lines = toLines(d, 'r1', () => 'id')
    expect(lines.map((l) => l.group)).toEqual([undefined, 'Für die Soße', 'Für die Soße'])
    expect(draftFromRecipe({ id: 'r1', title: 'x', steps: [], sourceType: 'picture', tags: {} }, lines, 'de').lines.map((l) => l.group)).toEqual([undefined, 'Für die Soße', 'Für die Soße'])
  })
})

describe('hasUnsavedWork', () => {
  it('is false for an untouched empty form and for a change that was undone', () => {
    const empty = emptyDraft()
    expect(hasUnsavedWork(empty, empty)).toBe(false)
    expect(hasUnsavedWork({ ...empty, title: '', tags: { effort: undefined } }, empty)).toBe(false)
  })
  it('is true for a typed draft that was changed, also only in the picture', () => {
    const empty = emptyDraft()
    expect(hasUnsavedWork({ ...empty, title: 'Soup' }, empty)).toBe(true)
    expect(hasUnsavedWork({ ...empty, image: new Blob(['x']) }, empty)).toBe(true)
  })
  it('is true for a fresh import; a stored recipe only after a change', () => {
    const fresh = draftFromImported(imported, { sourceType: 'url' }, 'en')
    expect(hasUnsavedWork(fresh, fresh)).toBe(true)
    const stored = draftFromRecipe(toRecipe(fresh, 'r1'), [], 'en')
    expect(hasUnsavedWork(stored, stored)).toBe(false)
    expect(hasUnsavedWork({ ...stored, time: '5' }, stored)).toBe(true)
  })
})
