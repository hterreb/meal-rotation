import { describe, expect, it } from 'vitest'
import { tagLabel } from './ui'

const t = (key: string) => `T:${key}`

describe('tagLabel', () => {
  it('translates effort words', () => {
    expect([tagLabel('Quick', t), tagLabel(' schnell ', t), tagLabel('langsam', t)]).toEqual(['T:recipes.effort.quick', 'T:recipes.effort.quick', 'T:recipes.effort.slow'])
  })

  it('treats inherited Object property names as plain tags', () => {
    expect(['constructor', '__proto__', 'toString', 'hasOwnProperty'].map((x) => tagLabel(x, t))).toEqual(['Constructor', '__proto__', 'Tostring', 'Hasownproperty'])
  })
})
