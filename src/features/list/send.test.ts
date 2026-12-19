import { describe, expect, it } from 'vitest'
import { translate } from '../../i18n/core'
import { listTitle } from './send'

const t = (lang: 'en' | 'de') => (key: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate(lang, key, p)

describe('listTitle', () => {
  it('names one week by its first day', () => {
    expect(listTitle('2026-12-21', 1, t('en'), 'en')).toBe('Week of December 21')
  })
  it('names two weeks from the first to the last day', () => {
    expect(listTitle('2026-12-21', 2, t('en'), 'en')).toBe('Dec 21 – Jan 3')
    expect(listTitle('2026-12-21', 2, t('de'), 'de')).toMatch(/^21\. Dez\.? – 3\. Jan/)
    expect(listTitle('2026-12-21', 3, t('en'), 'en')).toBe('Dec 21 – Jan 10')
  })
})
