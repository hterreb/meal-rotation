import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import { bringFailureKey, tagLabel } from './ui'

const t = (key: string) => `T:${key}`

describe('tagLabel', () => {
  it('translates effort words', () => {
    expect([tagLabel('Quick', t), tagLabel(' schnell ', t), tagLabel('langsam', t)]).toEqual(['T:recipes.effort.quick', 'T:recipes.effort.quick', 'T:recipes.effort.slow'])
  })

  it('treats inherited Object property names as plain tags', () => {
    expect(['constructor', '__proto__', 'toString', 'hasOwnProperty'].map((x) => tagLabel(x, t))).toEqual(['Constructor', '__proto__', 'Tostring', 'Hasownproperty'])
  })
})

describe('bringFailureKey', () => {
  it('names the reason, offline first', () => {
    expect(bringFailureKey(new ApiError('turnstile_failed'), false)).toBe('recipes.bring.why.offline')
    expect(bringFailureKey(new ApiError('turnstile_failed'), true)).toBe('recipes.bring.why.turnstile')
    expect(bringFailureKey(new ApiError('network'), true)).toBe('recipes.bring.why.network')
    expect(bringFailureKey(new ApiError('rate_limited'), true)).toBe('recipes.bring.why.rate')
    expect(bringFailureKey(new Error('boom'), true)).toBe('recipes.bring.why.other')
  })
})
