import { describe, expect, it } from 'vitest'
import { ingredientHeading, parseIngredientLine, scaleQuantity } from './ingredients'

describe('parseIngredientLine', () => {
  it('splits the spec example', () => {
    expect(parseIngredientLine('2 tbsp olive oil, extra virgin')).toEqual({
      quantity: 2, unit: 'tbsp', item: 'olive oil', note: 'extra virgin',
    })
  })
  it('reads German units', () => {
    expect(parseIngredientLine('2 EL Olivenöl')).toEqual({ quantity: 2, unit: 'tbsp', item: 'Olivenöl' })
    expect(parseIngredientLine('1 TL Salz')).toEqual({ quantity: 1, unit: 'tsp', item: 'Salz' })
    expect(parseIngredientLine('1 Bund Petersilie')).toEqual({ quantity: 1, unit: 'bunch', item: 'Petersilie' })
    expect(parseIngredientLine('3 Zehen Knoblauch')).toEqual({ quantity: 3, unit: 'clove', item: 'Knoblauch' })
    expect(parseIngredientLine('1 Dose gehackte Tomaten (400 g)')).toEqual({
      quantity: 1, unit: 'tin', item: 'gehackte Tomaten', note: '400 g',
    })
  })
  it('reads integers, decimals with dot or comma, attached units', () => {
    expect(parseIngredientLine('3 eggs')).toEqual({ quantity: 3, item: 'eggs' })
    expect(parseIngredientLine('1.5 l milk')).toEqual({ quantity: 1.5, unit: 'l', item: 'milk' })
    expect(parseIngredientLine('1,5 kg Kartoffeln')).toEqual({ quantity: 1.5, unit: 'kg', item: 'Kartoffeln' })
    expect(parseIngredientLine('200g flour')).toEqual({ quantity: 200, unit: 'g', item: 'flour' })
  })
  it('reads fractions', () => {
    expect(parseIngredientLine('1/2 cup sugar')).toEqual({ quantity: 0.5, unit: 'cup', item: 'sugar' })
    expect(parseIngredientLine('½ tsp salt')).toEqual({ quantity: 0.5, unit: 'tsp', item: 'salt' })
    expect(parseIngredientLine('1 ½ cups flour')).toEqual({ quantity: 1.5, unit: 'cup', item: 'flour' })
    expect(parseIngredientLine('1 1/2 cups flour')).toEqual({ quantity: 1.5, unit: 'cup', item: 'flour' })
    expect(parseIngredientLine('1½ EL Honig')).toEqual({ quantity: 1.5, unit: 'tbsp', item: 'Honig' })
  })
  it('takes the upper value of a range and keeps the range in the note', () => {
    expect(parseIngredientLine('2-3 tbsp olive oil')).toEqual({ quantity: 3, unit: 'tbsp', item: 'olive oil', note: '2-3' })
    expect(parseIngredientLine('2 bis 3 Zwiebeln, gewürfelt')).toEqual({
      quantity: 3, item: 'Zwiebeln', note: '2 bis 3, gewürfelt',
    })
  })
  it('keeps notes from parentheses and commas', () => {
    expect(parseIngredientLine('200 g butter (softened), cubed')).toEqual({
      quantity: 200, unit: 'g', item: 'butter', note: 'softened, cubed',
    })
  })
  it('handles lines without quantity and article quantities', () => {
    expect(parseIngredientLine('Salz')).toEqual({ item: 'Salz' })
    expect(parseIngredientLine('salt, to taste')).toEqual({ item: 'salt', note: 'to taste' })
    expect(parseIngredientLine('a pinch of salt')).toEqual({ quantity: 1, unit: 'pinch', item: 'salt' })
    expect(parseIngredientLine('eine Prise Salz')).toEqual({ quantity: 1, unit: 'pinch', item: 'Salz' })
  })
  it('does not treat an ordinary word as a unit', () => {
    expect(parseIngredientLine('2 large eggs')).toEqual({ quantity: 2, item: 'large eggs' })
    expect(parseIngredientLine('1 lemon')).toEqual({ quantity: 1, item: 'lemon' })
  })
  it('converts dl and oz to metric', () => {
    expect(parseIngredientLine('2 dl Milch')).toEqual({ quantity: 200, unit: 'ml', item: 'Milch' })
  })
  it('never throws and never drops text on lines it cannot parse', () => {
    for (const raw of ['2', '???', '(optional)', '1/0 g x', '', '   ', '½', '3 - 4', '- 200 g']) {
      const out = parseIngredientLine(raw)
      expect(typeof out.item).toBe('string')
    }
    expect(parseIngredientLine('2')).toEqual({ item: '2' })
    expect(parseIngredientLine('(optional)')).toEqual({ item: '(optional)' })
    expect(parseIngredientLine('???')).toEqual({ item: '???' })
    expect(parseIngredientLine('1/0 g x').item).toBeTruthy()
    expect(parseIngredientLine(undefined as unknown as string)).toEqual({ item: '' })
  })
})

describe('parseIngredientLine: multipacks', () => {
  it('multiplies "2 x 400 g tins" and keeps the pack count in the note', () => {
    expect(parseIngredientLine('2 x 400 g tins chopped tomatoes')).toEqual({ quantity: 800, unit: 'g', item: 'chopped tomatoes', note: '2 tins' })
    expect(parseIngredientLine('2 x 400 g Dosen Tomaten')).toEqual({ quantity: 800, unit: 'g', item: 'Tomaten', note: '2 Dosen' })
    expect(parseIngredientLine('3 x 250 ml Kokosmilch')).toEqual({ quantity: 750, unit: 'ml', item: 'Kokosmilch', note: '3 x' })
  })
  it('leaves other lines with an x alone', () => {
    expect(parseIngredientLine('2 x pasta').item).toBe('x pasta')
  })
})

describe('parseIngredientLine: sized containers and dual units', () => {
  it('multiplies the count by the container size', () => {
    expect(parseIngredientLine('3 15oz. cans pinto beans, divided')).toEqual({ quantity: 1276, unit: 'g', item: 'pinto beans', note: '3 cans, divided' })
    expect(parseIngredientLine('1 (15 oz.) can cannellini beans, drained')).toEqual({ quantity: 425, unit: 'g', item: 'cannellini beans', note: '1 can, drained' })
    expect(parseIngredientLine('2 14-ounce cans coconut milk')).toEqual({ quantity: 794, unit: 'g', item: 'coconut milk', note: '2 cans' })
    expect(parseIngredientLine('2 400 g Dosen Tomaten')).toEqual({ quantity: 800, unit: 'g', item: 'Tomaten', note: '2 Dosen' })
  })
  it('keeps the metric amount and moves the imperial one into the note', () => {
    expect(parseIngredientLine('400g/14oz can creamed corn')).toEqual({ quantity: 400, unit: 'g', item: 'can creamed corn', note: '14oz' })
    expect(parseIngredientLine('100 g / 3.5 oz dried rice noodles')).toEqual({ quantity: 100, unit: 'g', item: 'dried rice noodles', note: '3.5 oz' })
    expect(parseIngredientLine('1 litre/1¾ pints vegetable stock')).toEqual({ quantity: 1, unit: 'l', item: 'vegetable stock', note: '1¾ pints' })
    expect(parseIngredientLine('150 - 180 g/ 5 - 6 oz chicken breast')).toEqual({ quantity: 180, unit: 'g', item: 'chicken breast', note: '150 - 180, 5 - 6 oz' })
  })
  it('leaves a plain count and a plain unit alone', () => {
    expect(parseIngredientLine('2 cans chickpeas')).toEqual({ quantity: 2, unit: 'tin', item: 'chickpeas' })
    expect(parseIngredientLine('1 15 cm cinnamon stick').item).toBe('15 cm cinnamon stick')
  })
})

describe('scaleQuantity', () => {
  it('scales by servings and rounds to two decimals', () => {
    expect(scaleQuantity(200, 4, 2)).toBe(100)
    expect(scaleQuantity(1, 3, 1)).toBe(0.33)
    expect(scaleQuantity(2, 2, 6)).toBe(6)
  })
  it('leaves quantities alone when servings are missing or invalid', () => {
    expect(scaleQuantity(200, undefined, 2)).toBe(200)
    expect(scaleQuantity(200, 0, 2)).toBe(200)
    expect(scaleQuantity(undefined, 4, 2)).toBeUndefined()
  })
})

describe('ingredientHeading', () => {
  it('finds section headings in English and German', () => {
    expect(ingredientHeading('Streusel:')).toBe('Streusel')
    expect(ingredientHeading('  Für die Soße: ')).toBe('Für die Soße')
    expect(ingredientHeading('For the dressing:')).toBe('For the dressing')
  })
  it('leaves ingredient lines alone', () => {
    expect(ingredientHeading('Zucker: 100 g')).toBeUndefined()
    expect(ingredientHeading('1 EL Öl:')).toBeUndefined()
    expect(ingredientHeading('Salz')).toBeUndefined()
    expect(ingredientHeading(':')).toBeUndefined()
    expect(ingredientHeading('Mix everything together well and then leave it to rest for a while:')).toBeUndefined()
  })
})
