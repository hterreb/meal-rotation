import { describe, expect, it } from 'vitest'
import { translate, translatePlural } from '../../i18n/core'
import type { Leftover } from '../../db/types'
import { daysLeftInWeek, limitInfo, limitText, loggableSplits, nextSplitPlace, placeNote, stateText, type Tr } from './helpers'

const tr = (lang: 'en' | 'de'): Tr => ({
  t: (k, p) => translate(lang, k as never, p),
  plural: (b, n, p) => translatePlural(lang, b, n, p),
  date: (d) => d,
})
const TODAY = '2026-12-16'
const lo = (o: Partial<Leftover>): Leftover => ({
  id: 'a', batchId: 'b', title: 'Lasagne', place: 'fridge', portionsLeft: 2, cookedOn: '2026-12-15', storedOn: '2026-12-15',
  eatBy: '2026-12-17', guidanceEatBy: '2026-12-17', eatByOrigin: 'guidance', ...o,
})

describe('stateText', () => {
  it('maps every state of the §7 table', () => {
    expect(stateText(lo({ eatBy: '2026-12-19' }), TODAY, tr('en')).lines).toEqual(['3 days left'])
    expect(stateText(lo({}), TODAY, tr('en')).lines).toEqual(['Tomorrow at the latest'])
    expect(stateText(lo({ eatBy: TODAY }), TODAY, tr('en')).lines).toEqual(['Last day'])
    const past = stateText(lo({ eatBy: '2026-12-15' }), TODAY, tr('en'))
    expect(past).toMatchObject({ state: 'past', alert: true, lines: ['Past eat-by'] })
    const frozen = stateText(lo({ place: 'freezer', eatBy: undefined, frozenOn: '2026-12-03' }), TODAY, tr('en'))
    expect(frozen).toMatchObject({ state: 'frozen', alert: false, lines: ['In the freezer since 2026-12-03'] })
  })
  it('adds the quality line after 3 months in the freezer, and only the past state is an alert', () => {
    const old = stateText(lo({ place: 'freezer', eatBy: undefined, frozenOn: '2026-09-01' }), TODAY, tr('en'))
    expect(old.lines).toHaveLength(2)
    expect(old.lines[1]).toBe('Quality may have dropped')
    expect(old.alert).toBe(false)
    expect(stateText(lo({}), TODAY, tr('de')).lines).toEqual(['Spätestens morgen'])
  })
  it('never says safe', () => {
    for (const l of [lo({}), lo({ eatBy: TODAY }), lo({ eatBy: '2026-12-01' })]) {
      for (const lang of ['en', 'de'] as const) expect(stateText(l, TODAY, tr(lang)).lines.join(' ').toLowerCase()).not.toMatch(/safe|sicher/)
    }
  })
})

describe('limitInfo and limitText', () => {
  it('names the rule and its source', () => {
    const t = tr('en')
    const fridge = (days: number) => limitText(limitInfo(lo({ cookedOn: '2026-12-14', guidanceEatBy: `2026-12-${14 + days}` })), t)
    expect(fridge(2)).toBe('2 days in the fridge: UK Food Standards Agency')
    expect(fridge(3)).toContain('Verbraucherzentrale Hessen, SRF')
    expect(fridge(4)).toContain('USDA')
    expect(limitText(limitInfo(lo({ cookedOn: '2026-12-15', guidanceEatBy: '2026-12-16' })), t)).toBe('1 day: cooked rice, UK Food Standards Agency, Verbraucherzentrale NRW')
    expect(limitText(limitInfo(lo({ cookedOn: '2026-12-14', guidanceEatBy: '2026-12-17', rice: true })), t)).toBe('3 days: cooked rice, USDA (leftovers in general)')
    expect(limitText(limitInfo(lo({ thawedOn: '2026-12-15', guidanceEatBy: '2026-12-16' })), t)).toBe('1 day after thawing: UK Food Standards Agency, NSW Food Authority')
    expect(limitText(limitInfo(lo({ thawedOn: '2026-12-15', guidanceEatBy: '2026-12-17' })), t)).toContain('BfR')
    expect(limitText(limitInfo(lo({ thawedOn: '2026-12-15', guidanceEatBy: '2026-12-18' })), t)).toContain('USDA')
    expect(limitText(limitInfo(lo({ place: 'freezer', guidanceEatBy: undefined, freezerBestMonths: 4 })), t)).toContain('within 4 months')
    expect(limitText(limitInfo(lo({ place: 'freezer', guidanceEatBy: undefined })), t)).toContain('within 3 months')
    expect(limitText(limitInfo(lo({ place: 'kitchen', cookedOn: '2026-12-14', guidanceEatBy: '2026-12-17', eatByOrigin: 'recipe' })), t)).toBe('3 days, as stated by the recipe')
    expect(limitInfo(lo({ place: 'freezer', guidanceEatBy: undefined })).kind).toBe('freezer')
  })
})

describe('split places', () => {
  it('offers each place once, and skips places the dish cannot go to', () => {
    expect(nextSplitPlace(['fridge'], { freezable: 'yes' })).toBe('freezer')
    expect(nextSplitPlace(['fridge'], { freezable: 'no' })).toBeUndefined()
    expect(nextSplitPlace(['fridge', 'freezer'], { keepsAtRoomTemp: true })).toBe('kitchen')
    expect(nextSplitPlace(['fridge', 'freezer', 'kitchen'], { keepsAtRoomTemp: true })).toBeUndefined()
    expect(nextSplitPlace(['fridge'], undefined)).toBe('freezer')
  })
  it('notes why a chip is off or soft', () => {
    expect(placeNote('kitchen', {})).toBe('kitchenNo')
    expect(placeNote('kitchen', { keepsAtRoomTemp: true })).toBeUndefined()
    expect(placeNote('freezer', { freezable: 'no' })).toBe('freezerNo')
    expect(placeNote('freezer', { freezable: 'unknown' })).toBe('freezerUnknown')
    expect(placeNote('freezer', undefined)).toBe('freezerUnknown')
    expect(placeNote('freezer', { freezable: 'yes' })).toBeUndefined()
    expect(placeNote('fridge', {})).toBeUndefined()
  })
  it('logs only rows with portions, each place once', () => {
    expect(loggableSplits([{ place: 'fridge', portions: 2 }, { place: 'freezer', portions: 0 }, { place: 'fridge', portions: 3 }])).toEqual([{ place: 'fridge', portions: 2 }])
  })
})

describe('daysLeftInWeek', () => {
  it('runs from today to the end of the week', () => {
    expect(daysLeftInWeek('2026-12-16', '2026-12-14')).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
    expect(daysLeftInWeek('2026-12-20', '2026-12-14')).toEqual(['2026-12-20'])
  })
})
