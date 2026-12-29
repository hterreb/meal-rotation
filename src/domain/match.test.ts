import { describe, expect, it } from 'vitest'
import { AISLES, CATALOG } from './catalog'
import { parseIngredientLine } from './ingredients'
import { INDEX_COLLISIONS, MATCH_THRESHOLD, matchIngredient } from './match'

const id = (text: string) => matchIngredient(text).itemId

describe('catalog integrity', () => {
  it('has unique ids, valid aisles and no phrase claimed by two items', () => {
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length)
    const aisles = new Set(AISLES.map((a) => a.id))
    expect(CATALOG.every((c) => aisles.has(c.aisle))).toBe(true)
    expect(INDEX_COLLISIONS).toEqual([])
  })
  it('has about 500 items and about 30 staples', () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(280)
    expect(CATALOG.length).toBeLessThanOrEqual(560)
    const staples = CATALOG.filter((c) => c.staple).length
    expect(staples).toBeGreaterThanOrEqual(25)
    expect(staples).toBeLessThanOrEqual(35)
  })
})

describe('matchIngredient: synonyms, languages, plurals', () => {
  it('maps passata, strained tomatoes and passierte Tomaten to one item', () => {
    expect(id('passata')).toBe('passata')
    expect(id('strained tomatoes')).toBe('passata')
    expect(id('passierte Tomaten')).toBe('passata')
  })
  it('maps extra virgin olive oil and German names to olive oil', () => {
    expect(id('extra virgin olive oil')).toBe('olive_oil')
    expect(id('Olivenöl')).toBe('olive_oil')
    expect(id('natives Olivenöl extra')).toBe('olive_oil')
  })
  it('ignores case, plurals, umlauts and filler words', () => {
    expect(id('TOMATOES')).toBe('tomato')
    expect(id('Tomaten')).toBe('tomato')
    expect(id('frische Petersilie')).toBe('parsley')
    expect(id('fresh basil leaves')).toBe('basil')
    expect(id('Süßkartoffeln')).toBe('sweet_potato')
    expect(id('Suesskartoffel')).toBe('sweet_potato')
    expect(id('Kreuzkümmel')).toBe('cumin')
    expect(id('Zwiebeln')).toBe('onion')
    expect(id('red onions')).toBe('red_onion')
    expect(id('eggs')).toBe('egg')
    expect(id('Eier')).toBe('egg')
  })
  it('ignores notes after a comma or in parentheses', () => {
    expect(id('olive oil, extra virgin')).toBe('olive_oil')
    expect(id('butter (softened)')).toBe('butter')
  })
  it('reports a high confidence for a link and the threshold separates the tiers', () => {
    expect(matchIngredient('milk').confidence).toBeGreaterThanOrEqual(MATCH_THRESHOLD)
    expect(matchIngredient('fresh milk').confidence).toBeGreaterThanOrEqual(MATCH_THRESHOLD)
  })
})

describe('matchIngredient: false-positive traps (precision before coverage)', () => {
  it('coconut milk is not milk', () => {
    expect(id('coconut milk')).toBe('coconut_milk')
    expect(id('Kokosmilch')).toBe('coconut_milk')
  })
  it('milk lookalikes stay apart from milk', () => {
    expect(id('rice milk')).toBeUndefined()
    expect(id('milk chocolate')).toBe('chocolate')
    expect(id('almond milk')).toBe('almond_milk')
  })
  it('Tomatenmark is tomato paste, not tomatoes', () => {
    expect(id('Tomatenmark')).toBe('tomato_paste')
    expect(id('tomato paste')).toBe('tomato_paste')
    expect(id('Tomatensauce')).toBe('tomato_sauce')
  })
  it('Frühlingszwiebeln are not Zwiebeln', () => {
    expect(id('Frühlingszwiebeln')).toBe('spring_onion')
    expect(id('Zwiebeln')).toBe('onion')
    expect(id('spring onions')).toBe('spring_onion')
  })
  it('a known word inside a longer unknown phrase is never linked', () => {
    for (const text of ['apple pie filling', 'tomato soup', 'peanut oil']) {
      const r = matchIngredient(text)
      expect(r.itemId, text).toBeUndefined()
      expect(r.confidence, text).toBeLessThan(MATCH_THRESHOLD)
    }
  })
  it('foods that are items of their own link to them (garlic bread, lemon curd, potato salad, chocolate milk)', () => {
    expect(id('garlic bread')).toBe('garlic_bread')
    expect(id('lemon curd')).toBe('lemon_curd')
    expect(id('Kartoffelsalat')).toBe('deli_salad')
    expect(id('chocolate milk')).toBe('milkshake')
  })
  it('stock is not the meat: chicken stock and beef stock link to broth, not to chicken or beef', () => {
    expect(id('chicken stock')).toBe('chicken_broth')
    expect(id('Hühnerbrühe')).toBe('chicken_broth')
    expect(id('beef stock cube')).toBe('beef_broth')
    expect(id('chicken')).toBe('whole_chicken')
  })
  it('lemon decision: juice and zest of a counted fruit link to the fruit, bottled juice is its own item', () => {
    expect(id('Zitronensaft')).toBe('lemon_juice')
    expect(id('lemon juice')).toBe('lemon_juice')
    expect(id('Zitronenschale')).toBe('lemon')
    expect(id('lemon zest')).toBe('lemon')
    expect(id('Saft von 1 Zitrone')).toBe('lemon')
    expect(id('juice of 2 limes')).toBe('lime')
    expect(id('abgeriebene Schale einer Zitrone')).toBe('lemon')
    expect(id('Limettensaft')).toBe('lime_juice')
  })
  it('ground coriander is not the fresh herb; bare English "coriander" stays ambiguous', () => {
    expect(id('Koriander, gemahlen')).toBe('ground_coriander')
    expect(id('ground coriander')).toBe('ground_coriander')
    expect(id('chopped coriander')).toBe('cilantro')
    expect(id('coriander')).toBeUndefined()
  })
  it('a preserved or processed form never links to the fresh item', () => {
    for (const text of [ 'whole peeled tomatoes', 'frozen tomatoes', 'dried mushrooms', 'tomato soup', 'Tomatensuppe', 'pickled onions']) {
      expect(id(text), text).toBeUndefined()
    }
    expect(id('Tomaten aus der Dose')).toBe('canned_tomatoes')
  })
  it('unit or note context sends fresh items to their canned form or leaves them unmatched', () => {
    expect(matchIngredient('Tomaten', { unit: 'tin' }).itemId).toBe('canned_tomatoes')
    expect(matchIngredient('Tomaten', { note: '2 Dosen' }).itemId).toBe('canned_tomatoes')
    expect(matchIngredient('Gurken', { unit: 'jar' }).itemId).toBe('gherkins')
    expect(matchIngredient('Dose Tomaten').itemId).toBe('canned_tomatoes')
    expect(matchIngredient('Champignons', { unit: 'tin' }).itemId).toBeUndefined()
    expect(matchIngredient('Tomaten', { unit: 'g' }).itemId).toBe('tomato')
    expect(matchIngredient('Honig', { unit: 'jar' }).itemId).toBe('honey')
    expect(matchIngredient('Tomaten').itemId).toBe('tomato')
  })
  it('lookalikes of cheaper items stay apart', () => {
    expect(id('self-raising flour')).toBe('self_raising_flour')
    expect(id('Butterschmalz')).toBe('ghee')
    expect(id('Dinkelmehl')).toBe('spelt_flour')
    expect(id('tortilla chips')).toBe('tortilla_chips')
    expect(id('Kokosnussöl')).toBeUndefined()
  })
  it('a note after a comma may complete a name, never replace it', () => {
    expect(id('Thymian, getrocknet')).toBe('dried_thyme')
    expect(id('Thymian, frisch gehackt')).toBe('thyme')
    expect(id('Zwiebel, fein gewürfelt')).toBe('onion')
  })
  it('counting and packaging words and German umlaut plurals are handled generally', () => {
    expect(id('Bund Koriander')).toBe('cilantro')
    expect(id('Kopf Salat')).toBe('lettuce')
    expect(id('Kpf. Weißkohl')).toBe('white_cabbage')
    expect(id('package cream cheese')).toBe('cream_cheese')
    expect(id('Entenbrüste')).toBe('duck_breast')
    expect(id('Kartoffeln festkochend')).toBe('potato')
    expect(id('sage leaves')).toBe('sage')
    expect(id('Butter zum Braten')).toBe('butter')
  })
  it('empty or nonsense input does not match', () => {
    expect(matchIngredient('')).toEqual({ confidence: 0 })
    expect(matchIngredient('xyzzy')).toEqual({ confidence: 0 })
    expect(matchIngredient('2 3 4').itemId).toBeUndefined()
  })
})

describe('Paprika with a spoon or a pinch is the spice (N12)', () => {
  it.each(['1 TL Paprika', '1 tsp paprika', '2 tbsp paprika', '1 EL Paprika', '1 pinch paprika', '1 Prise Paprika', 'a pinch of paprika', 'Prise Paprika', 'pinch of paprika'])('%s', (raw) => {
    const p = parseIngredientLine(raw)
    expect(matchIngredient(p.item, { unit: p.unit, note: p.note }).itemId).toBe('paprika_powder')
  })
  it.each(['2 Paprika', '200 g Paprika', 'Paprika', '1 TL rote Paprika'])('%s stays bell pepper', (raw) => {
    const p = parseIngredientLine(raw)
    expect(matchIngredient(p.item, { unit: p.unit, note: p.note }).itemId).toBe('bell_pepper')
  })
})

const line = (raw: string) => {
  const p = parseIngredientLine(raw)
  return matchIngredient(p.item, { unit: p.unit, note: p.note }).itemId
}

describe('Coriander by the teaspoon or pinch is ground coriander', () => {
  it.each(['1 tsp coriander', '1 TL Koriander', '1 pinch coriander'])('%s', (raw) => expect(line(raw)).toBe('ground_coriander'))
  it.each(['2 tbsp coriander', '1 TL frischer Koriander, gehackt', 'coriander'])('%s is not', (raw) => expect(line(raw)).not.toBe('ground_coriander'))
})

describe('Alternatives and prep words', () => {
  it.each([
    ['500g/ 1 lb pork mince / ground pork', 'minced_meat'],
    ['100 g Schmand oder Crème fraîche', 'sour_cream'],
    ['2 chicken or turkey breasts', 'chicken_breast'],
    ['2 cups (500ml) chicken or vegetable broth/stock', 'chicken_broth'],
    ['1 tbsp sunflower or vegetable oil', 'vegetable_oil'],
    ['400g can flageolet or butter beans drained and rinsed', 'white_beans'],
    ['6 canned or jarred artichokes halved', 'artichoke_hearts'],
    ['800 g geschälte, ganze Tomaten aus der Dose', 'canned_tomatoes'],
  ])('%s', (raw, want) => expect(line(raw)).toBe(want))
  it('still keeps a whole name with the word "and"', () => expect(id('salt and pepper')).toBeUndefined())
})

describe('Regional words and cuts', () => {
  it.each([
    ['250 g Faschiertes', 'minced_meat'],
    ['1 kg falsches Filet (vom Rind; aus der Schulter)', 'beef'],
    ['500 g Hähnchengeschnetzeltes, mariniert', 'chicken_breast'],
    ['10 ounce Chicken Cutlets', 'chicken_breast'],
    ['100 g Boursin', 'cream_cheese'],
    ['0.5 kpf Kraut', 'white_cabbage'],
    ['1 ganzes Kaninchen (zerlegt)', 'rabbit'],
    ['600 g Seitan Chicken Style (oder gekaufte vegane Hähnchen-Schnetzel)', 'seitan'],
    ['300 g Softpflaume', 'prunes'],
    ['2 Stk. Flammkuchenteig (je 260g)', 'pizza_dough'],
    ['600 g Kasseler (ohne Knochen)', 'kassler'],
    ['375 g Hähncheninnenbrustfilet', 'chicken_breast'],
    ['1 (10.5 ounce) can condensed cream of chicken soup', 'condensed_soup'],
    ['2 cups croutons (any flavor, about 4 ounces)', 'croutons'],
    ['16-20 Gyoza Teigblätter (oder Wan-Tan-Teigblätter)', 'dumpling_wrappers'],
    ['14 ounces Italian chicken sausage (uncooked, sweet or hot)', 'sausage'],
    ['8 Hähnchenunterkeulen', 'chicken_thigh'],
    ['4 (6-oz) tilapia fillets', 'cod'],
    ['1 fully cooked rotisserie chicken (shredded)', 'whole_chicken'],
    ['800 g Wildschweinfleisch (ohne Knochen; z. B. aus der Keule)', 'wild_boar'],
    ['1 pound lump crab meat (picked over for shells)', 'crab'],
    ['2 (6-ounce) boxes stuffing mix (chicken or regular flavor)', 'stuffing_mix'],
    ['150 g Kochsahne leicht', 'cream'],
    ['500 g Paprikaschoten rot und gelb (nach Belieben gemischt)', 'bell_pepper'],
  ])('%s', (raw, want) => expect(line(raw)).toBe(want))
})

describe('matchIngredient: describing words and "cheese" (corpus of 276 pages, 29 December 2026)', () => {
  it.each([
    ['crumbled feta cheese', 'feta'],
    ['sharp cheddar cheese', 'cheddar'],
    ['parmesan cheese', 'parmesan'],
    ['Gouda Käse', 'gouda'],
    ['reduced sodium chicken broth', 'chicken_broth'],
    ['old-fashioned rolled oats', 'oats'],
    ['floury potatoes', 'potato'],
    ['mittelgroße vorwiegend fest kochende Kartoffeln', 'potato'],
    ['tiefgekühlte Erbse', 'peas'],
    ['half & half', 'half_and_half'],
    ['Geflügelfond', 'chicken_broth'],
    ['Frittierfett', 'vegetable_oil'],
  ])('%s', (text, want) => expect(id(text)).toBe(want))
  it('keeps items with "cheese" in their name and leaves the rest to the AI', () => {
    expect(id('cream cheese')).toBe('cream_cheese')
    expect(id('goat cheese')).toBe('goat_cheese')
    expect(id('cheese sauce')).toBeUndefined()
    // "Shredded cooked chicken" is not the whole bird: the AI decides.
    expect(id('shredded cooked chicken')).toBeUndefined()
  })
})
