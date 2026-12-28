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
  it('reads a unit joined to the number by a hyphen', () => {
    expect(parseIngredientLine('14-ounce can diced tomatoes')).toEqual(parseIngredientLine('14 ounce can diced tomatoes'))
    expect(parseIngredientLine('28-ounce can crushed tomatoes (Tuttorosso or San Marzano)')).toEqual({ quantity: 794, unit: 'g', item: 'can crushed tomatoes', note: 'Tuttorosso or San Marzano' })
    expect(parseIngredientLine('14.5-oz. can diced tomatoes')).toMatchObject({ quantity: 411, unit: 'g' })
    expect(parseIngredientLine('1-pound pork loin')).toEqual({ quantity: 454, unit: 'g', item: 'pork loin' })
    expect(parseIngredientLine('250-g-Packung Quark')).toEqual({ quantity: 250, unit: 'g', item: 'Packung Quark' })
    expect(parseIngredientLine('2 400-g-Dosen Tomaten')).toEqual({ quantity: 800, unit: 'g', item: 'Tomaten', note: '2 Dosen' })
    expect(parseIngredientLine('2-inch piece ginger')).toEqual({ quantity: 2, item: 'inch piece ginger' })
  })
  it('leaves a plain count and a plain unit alone', () => {
    expect(parseIngredientLine('2 cans chickpeas')).toEqual({ quantity: 2, unit: 'tin', item: 'chickpeas' })
    expect(parseIngredientLine('1 15 cm cinnamon stick').item).toBe('15 cm cinnamon stick')
  })
})

describe('parseIngredientLine: thousands or decimal (audit N11)', () => {
  const amount = (raw: string) => {
    const { quantity, unit } = parseIngredientLine(raw)
    return `${quantity} ${unit}`
  }
  it('reads one separator and three digits as thousands before g and ml', () => {
    expect(amount('1,000 g flour')).toBe('1000 g')
    expect(amount('1.000 g Mehl')).toBe('1000 g')
    expect(amount('1,500ml water')).toBe('1500 ml')
    expect(amount('1.500 ml Wasser')).toBe('1500 ml')
    expect(amount('1,000-1,500 g potatoes')).toBe('1500 g')
    expect(amount('2 x 1.000 g Kartoffeln')).toBe('2000 g')
    expect(parseIngredientLine('1 pumpkin (about 1,000 g)').note).toBe('about 1000 g')
  })
  it('reads everything else as a decimal', () => {
    expect(amount('1.5 kg potatoes')).toBe('1.5 kg')
    expect(amount('1,5 kg Kartoffeln')).toBe('1.5 kg')
    expect(amount('0,5 l Milch')).toBe('0.5 l')
    expect(amount('1,250 kg Kartoffeln')).toBe('1.25 kg')
    expect(amount('1.250 kg potatoes')).toBe('1.25 kg')
    expect(amount('0.125 l cream')).toBe('0.125 l')
    expect(amount('0,125 l Sahne')).toBe('0.125 l')
    expect(amount('1.25 g yeast')).toBe('1.25 g')
  })
})

describe('parseIngredientLine: common forms (audit N16)', () => {
  it.each<[string, number, string | undefined, string, string?]>([
    ['200g/7oz flour', 200, 'g', 'flour', '7oz'],
    ['1-1/2 cups flour', 1.5, 'cup', 'flour'],
    ['8 fl oz milk', 240, 'ml', 'milk'],
    ['8 fl. oz. milk', 240, 'ml', 'milk'],
    ['240ml/8fl oz milk', 240, 'ml', 'milk', '8fl oz'],
    ['1 400g tin chopped tomatoes', 400, 'g', 'chopped tomatoes', '1 tin'],
    ['1 400g/14oz tin chopped tomatoes', 400, 'g', 'chopped tomatoes', '1 tin, 14oz'],
    ['1 x 400g/14oz tin chopped tomatoes', 400, 'g', 'chopped tomatoes', '14oz, 1 tin'],
    ['2 x 400g tins tomatoes', 800, 'g', 'tomatoes', '2 tins'],
    ['1 (400g) can tomatoes', 400, 'g', 'tomatoes', '1 can'],
    ['2 gehäufte EL Mehl', 2, 'tbsp', 'Mehl', 'gehäufte'],
    ['1 gestrichener TL Salz', 1, 'tsp', 'Salz', 'gestrichener'],
    ['1 gestr. TL Salz', 1, 'tsp', 'Salz', 'gestr.'],
    ['1 heaped tsp cumin', 1, 'tsp', 'cumin', 'heaped'],
    ['a good pinch of salt', 1, 'pinch', 'salt', 'good'],
    ['1 Pck. Vanillezucker', 1, 'pack', 'Vanillezucker'],
    ['1 bunch coriander', 1, 'bunch', 'coriander'],
    ['1 bunch of coriander', 1, 'bunch', 'coriander'],
    ['1 Bund Koriander', 1, 'bunch', 'Koriander'],
    ['juice of 1 lemon', 1, undefined, 'lemon', 'juice of'],
    ['juice of half a lemon', 0.5, undefined, 'lemon', 'juice of'],
    ['zest and juice of 2 limes', 2, undefined, 'limes', 'zest and juice of'],
    ['Saft einer Zitrone', 1, undefined, 'Zitrone', 'Saft'],
    ['Saft von ½ Zitrone', 0.5, undefined, 'Zitrone', 'Saft von'],
    ['2-3 EL Öl', 3, 'tbsp', 'Öl', '2-3'],
    ['ca. 200 g Mehl', 200, 'g', 'Mehl'],
  ])('%s', (raw, quantity, unit, item, note) => {
    expect(parseIngredientLine(raw)).toEqual({ quantity, item, ...(unit ? { unit } : {}), ...(note ? { note } : {}) })
  })
  it('keeps a size word that is not before a unit, and a juice without a count', () => {
    expect(parseIngredientLine('2 large eggs').item).toBe('large eggs')
    expect(parseIngredientLine('juice of the lemon')).toEqual({ item: 'juice of the lemon' })
    expect(parseIngredientLine('Saft')).toEqual({ item: 'Saft' })
  })
  it('stays fast on long hostile lines', () => {
    const lines = ['1'.repeat(1e5), '1,000'.repeat(2e4), '('.repeat(1e5), `x${';'.repeat(1e5)}x`, `1 ${'heaped '.repeat(2e4)}`,
      `1 g/${'1 '.repeat(5e4)}`, `juice of ${'a '.repeat(5e4)}`, `2 ${'knoblauchzehe '.repeat(1e4)}`, `1${' '.repeat(1e5)}x`,
      `${'('.repeat(5e4)}${')'.repeat(5e4)}`, '()'.repeat(5e4), 'fresh, '.repeat(2e4), 'a/n'.repeat(3e4), `1 TL${' ,'.repeat(5e4)}`]
    const start = performance.now()
    lines.forEach(parseIngredientLine)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('parseIngredientLine: garlic cloves (audit N17)', () => {
  it('reads the clove as the unit in both languages', () => {
    for (const [raw, item] of [['2 cloves garlic', 'garlic'], ['2 garlic cloves', 'garlic'], ['2 Knoblauchzehen', 'Knoblauch'], ['2 Zehen Knoblauch', 'Knoblauch']]) {
      expect(parseIngredientLine(raw)).toEqual({ quantity: 2, unit: 'clove', item })
    }
    expect(parseIngredientLine('Knoblauchzehen')).toEqual({ item: 'Knoblauchzehen' })
  })
})

describe('parseIngredientLine: forms from the accuracy test recipes', () => {
  it.each<[string, number, string | undefined, string, string?]>([
    ['800 g geschälte, ganze Tomaten aus der Dose', 800, 'g', 'geschälte ganze Tomaten aus der Dose'],
    ['4 boneless, skinless chicken thighs', 4, undefined, 'boneless skinless chicken thighs'],
    ['2 large, ripe avocados, sliced', 2, undefined, 'large ripe avocados', 'sliced'],
    ['2 Zwiebeln, gehackt', 2, undefined, 'Zwiebeln', 'gehackt'],
    ['1.5 TL Kräuter, italienische', 1.5, 'tsp', 'Kräuter', 'italienische'],
    ['480 g Nudeln (gegarte (ca. 160 g trockene))', 480, 'g', 'Nudeln', 'gegarte (ca. 160 g trockene)'],
    ['200 g Reis (roh) (ca. 2 Tassen (à 100 g))', 200, 'g', 'Reis', 'roh, ca. 2 Tassen (à 100 g)'],
    ['1 Stange/n Porree', 1, 'stick', 'Porree'],
    ['2 Zehe/n Knoblauch', 2, 'clove', 'Knoblauch'],
    ['1 Scheibe/n Schweinebauch', 1, 'slice', 'Schweinebauch'],
    ['2 Dose/n Tomaten', 2, 'tin', 'Tomaten'],
    ['2 Zweig/e Thymian', 2, 'sprig', 'Thymian'],
    ['1 Zwiebel/n', 1, undefined, 'Zwiebel'],
    ['400g/14oz tin tomatoes', 400, 'g', 'tin tomatoes', '14oz'],
    ['4 unit Scallions', 4, 'piece', 'Scallions'],
    ['1 unit Apricot Jam', 1, 'piece', 'Apricot Jam'],
    ['1 unit(s) Lime', 1, 'piece', 'Lime'],
    ['2 unit Garlic Clove', 2, 'clove', 'Garlic'],
    ['1 TL, gehäuft Majoran', 1, 'tsp', 'Majoran', 'gehäuft'],
    ['1.5 TL, gehäuft Kräuter, italienische', 1.5, 'tsp', 'Kräuter', 'gehäuft, italienische'],
    ['1 TL, gestr. Zucker', 1, 'tsp', 'Zucker', 'gestr.'],
    ['1 EL gestrichen Mehl', 1, 'tbsp', 'Mehl', 'gestrichen'],
  ])('%s', (raw, quantity, unit, item, note) => {
    expect(parseIngredientLine(raw)).toEqual({ quantity, item, ...(unit ? { unit } : {}), ...(note ? { note } : {}) })
  })
  it('reads doubled brackets as one', () => {
    expect(parseIngredientLine('2 whole carrots ((chopped))')).toEqual({ quantity: 2, item: 'whole carrots', note: 'chopped' })
  })
  it('leaves unmatched brackets and words that only describe as they are', () => {
    expect(parseIngredientLine('1 onion (large').item).toBe('onion (large')
    expect(parseIngredientLine('1 onion) red').item).toBe('onion) red')
    expect(parseIngredientLine('frisch, gehackt')).toEqual({ item: 'frisch', note: 'gehackt' })
    expect(parseIngredientLine('100 g Level-Mix').item).toBe('Level-Mix')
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
