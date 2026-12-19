import { describe, expect, it } from 'vitest'
import { signBringToken } from '../scripts/bring-sign.mjs'
import { verifyToken } from './bring'

describe('scripts/bring-sign.mjs', () => {
  it('makes tokens that verifyToken accepts', async () => {
    const input = { title: 'Link check', lines: ['500 g Spaghetti', 'Käse <b>'], servings: 2, lang: 'de' }
    const res = await verifyToken('test-key', signBringToken('test-key', input))
    expect(res.ok && res.payload).toMatchObject({ t: 'Link check', l: input.lines, s: 2, g: 'de' })
    expect((await verifyToken('other-key', signBringToken('test-key', input))).ok).toBe(false)
  })
})
