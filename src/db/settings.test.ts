import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { getSettings, updateSettings } from './settings'

beforeEach(async () => {
  await db.settings.clear()
})

describe('updateSettings', () => {
  it('keeps both fields when two updates run concurrently', async () => {
    await Promise.all([updateSettings({ language: 'de' }), updateSettings({ planningDay: 3 })])
    const s = await getSettings()
    expect(s.language).toBe('de')
    expect(s.planningDay).toBe(3)
  })
})
