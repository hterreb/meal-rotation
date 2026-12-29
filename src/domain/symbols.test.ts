import { describe, expect, it } from 'vitest'
import symbols from '../assets/symbols/symbols.json'
import { CATALOG } from './catalog'
import { SYMBOL_BY_ITEM, symbolFor } from './symbols'

const symbolIds = new Set((symbols as { id: string }[]).map((s) => s.id))
const catalogIds = new Set(CATALOG.map((c) => c.id))

describe('SYMBOL_BY_ITEM', () => {
  it('maps only to symbol ids that exist in symbols.json', () => {
    for (const [item, sym] of Object.entries(SYMBOL_BY_ITEM)) expect(symbolIds.has(sym), `${item} -> ${sym}`).toBe(true)
  })
  it('has only catalog item ids as keys', () => {
    for (const item of Object.keys(SYMBOL_BY_ITEM)) expect(catalogIds.has(item), item).toBe(true)
  })
  it('shares a symbol only inside one row', () => {
    const shared = new Map<string, string[]>()
    for (const [item, sym] of Object.entries(SYMBOL_BY_ITEM)) shared.set(sym, [...(shared.get(sym) ?? []), item])
    const multi = [...shared.entries()].filter(([, items]) => items.length > 1).map(([s, i]) => `${s}:${i.sort().join('+')}`).sort()
    expect(multi).toEqual([
      'bake-breadcrumbs:breadcrumbs+stuffing_mix',
      'bread-rusks:croutons+rusks',
      'chill-fresh-pasta:dumpling_wrappers+fresh_pasta',
      'chill-tofu:seitan+tofu',
      'dairy-butter:butter+herb_butter',
      'dairy-cream:cream+half_and_half',
      'dairy-ghee:ghee+lard',
      'dairy-plant-drink:almond_milk+soy_milk',
      'fish-prawns:crab+shrimp',
      'fish-whole:mackerel+sea_bass+trout',
      'fruit-blueberry:blueberry+fresh_cranberries',
      'grain-dried-beans:black_beans+dried_beans',
      'grain-lentils:lentils+red_lentils+split_peas',
      'grain-rice:basmati+brown_rice+pudding_rice+rice+risotto_rice+wild_rice',
      'herb-thyme:dried_thyme+thyme',
      'meat-ham:ham+kassler',
      'meat-poultry-mince:minced_chicken+minced_turkey',
      'meat-roast:rabbit+roasting_joint+wild_boar',
      'spice-paprika:paprika_powder+smoked_paprika',
      'tin-kidney-beans:kidney_beans+pinto_beans+white_beans',
      'tin-soup:condensed_soup+tinned_soup',
      'tin-sweetcorn:creamed_corn+sweetcorn',
    ])
  })
  it('spot checks', () => {
    expect(symbolFor('zucchini')).toBe('veg-courgette')
    expect(symbolFor('bell_pepper')).toBe('veg-pepper')
    expect(symbolFor('ketchup')).toBe('sauce-ketchup')
    expect(symbolFor('pasta')).toBe('grain-pasta')
    expect(symbolFor('custom-1')).toBeUndefined()
  })
})
