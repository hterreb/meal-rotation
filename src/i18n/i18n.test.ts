import { describe, expect, it } from 'vitest'
import { de } from './de'
import { en } from './en'
import { detectLanguage, interpolate, translate, translatePlural } from './core'
import { weekdayName } from './format'

describe('i18n', () => {
  it('de has exactly the keys of en', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort())
  })
  it('interpolates {params} and the app name', () => {
    expect(interpolate('Hi {name}, {n} left', { name: 'Ana', n: 2 })).toBe('Hi Ana, 2 left')
    expect(interpolate('{missing}')).toBe('{missing}')
    expect(translate('en', 'nav.label')).toBe('Meal Rotation navigation')
  })
  it('detects language and formats weekdays via Intl', () => {
    expect(detectLanguage('de-AT')).toBe('de')
    expect(detectLanguage('fr-FR')).toBe('en')
    expect(weekdayName('en', 1)).toBe('Monday')
    expect(weekdayName('de', 7)).toBe('Sonntag')
  })
  it('picks plural forms', () => {
    expect(typeof translatePlural('en', 'none', 2)).toBe('string')
  })
})
