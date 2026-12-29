import { describe, expect, it } from 'vitest'
import { CATALOG } from '../catalog'
import { FOOD_GROUPS } from '../../db/types'
import items from './items.json'

type Entry = {
  group: string
  units?: Record<string, number>
  cooked?: number
  density?: number
  nonFood?: boolean
}
const data = items as Record<string, Entry>
const UNITS = ['piece', 'clove', 'tin', 'bunch', 'jar', 'pack', 'slice', 'stick', 'sprig', 'handful', 'pinch', 'tsp', 'tbsp', 'cup', 'dash', 'bone']

describe('nutrition-data/items.json', () => {
  it('has an entry for every catalog id', () => {
    const missing = CATALOG.filter((c) => !data[c.id]).map((c) => c.id)
    expect(missing).toEqual([])
  })

  it('has no unknown ids except prepared_stock', () => {
    const ids = new Set(CATALOG.map((c) => c.id))
    const unknown = Object.keys(data).filter((id) => !ids.has(id) && id !== 'prepared_stock')
    expect(unknown).toEqual([])
    expect(data.prepared_stock).toEqual({ group: 'other' })
  })

  it('uses valid groups', () => {
    const bad = Object.entries(data).filter(([, e]) => !(FOOD_GROUPS as readonly string[]).includes(e.group))
    expect(bad.map(([id]) => id)).toEqual([])
  })

  it('has plausible weights, factors and densities', () => {
    const problems: string[] = []
    for (const [id, e] of Object.entries(data)) {
      for (const [u, w] of Object.entries(e.units ?? {})) {
        if (!UNITS.includes(u)) problems.push(`${id}: unit ${u}`)
        if (!(w > 0) || w >= 5000) problems.push(`${id}: ${u}=${w}`)
      }
      if (e.cooked !== undefined && !(e.cooked >= 1.5 && e.cooked <= 4)) problems.push(`${id}: cooked=${e.cooked}`)
      if (e.density !== undefined && !(e.density >= 0.1 && e.density <= 2)) problems.push(`${id}: density=${e.density}`)
      if (e.nonFood !== undefined && e.nonFood !== true) problems.push(`${id}: nonFood`)
    }
    expect(problems).toEqual([])
  })
})
