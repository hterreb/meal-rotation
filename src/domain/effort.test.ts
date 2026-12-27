import { describe, expect, it } from 'vitest'
import { effortFromTime } from './effort'

describe('effortFromTime', () => {
  it('has one set of thresholds: up to 30 quick, 60 and more slow', () => {
    expect([30, 31, 59, 60].map(effortFromTime)).toEqual(['quick', 'normal', 'normal', 'slow'])
    expect(effortFromTime(undefined)).toBeUndefined()
  })
})
