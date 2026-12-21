import { describe, expect, it } from 'vitest'
import { canFlip, clampOffset, edgeSide, offsetOf, rangeParts, swipeDirection, titleKey, weekTitle } from './nav'

describe('week navigation helpers', () => {
  it('offsetOf counts weeks from the current week start', () => {
    expect(offsetOf('2026-12-14', '2026-12-14')).toBe(0)
    expect(offsetOf('2026-12-14', '2026-12-28')).toBe(2)
    expect(offsetOf('2026-12-14', '2026-12-07')).toBe(-1)
  })
  it('clampOffset stays inside the board', () => {
    expect(clampOffset(-9, -2, 8)).toBe(-2)
    expect(clampOffset(9, -2, 8)).toBe(8)
    expect(clampOffset(3, -2, 8)).toBe(3)
  })
  it('titleKey names only last, this and next week', () => {
    expect(titleKey(0)).toBe('week.title.this')
    expect(titleKey(1)).toBe('week.title.next')
    expect(titleKey(-1)).toBe('week.title.last')
    expect(titleKey(2)).toBeNull()
    expect(titleKey(-2)).toBeNull()
  })
  it('weekTitle names a week by its distance', () => {
    expect(weekTitle(0)).toEqual({ key: 'week.title.this' })
    expect(weekTitle(1)).toEqual({ key: 'week.title.next' })
    expect(weekTitle(-1)).toEqual({ key: 'week.title.last' })
    expect(weekTitle(2)).toEqual({ key: 'week.title.ahead', count: 2 })
    expect(weekTitle(12)).toEqual({ key: 'week.title.ahead', count: 12 })
    expect(weekTitle(-3)).toEqual({ key: 'week.title.ago', count: 3 })
  })
  it('rangeParts tells when both dates share a month', () => {
    expect(rangeParts('2027-01-04', '2027-01-10').sameMonth).toBe(true)
    expect(rangeParts('2026-12-28', '2027-01-03').sameMonth).toBe(false)
  })
  it('edgeSide finds the left and right edge zones', () => {
    expect(edgeSide(5, 0, 400)).toBe('left')
    expect(edgeSide(395, 0, 400)).toBe('right')
    expect(edgeSide(200, 0, 400)).toBeNull()
  })
  it('canFlip never goes into the past or past the horizon', () => {
    expect(canFlip('left', 0, 0, 8)).toBe(false)
    expect(canFlip('left', 1, 0, 8)).toBe(true)
    expect(canFlip('right', 8, 0, 8)).toBe(false)
    expect(canFlip('right', 7, 0, 8)).toBe(true)
    expect(canFlip(null, 3, 0, 8)).toBe(false)
  })
  it('swipeDirection needs a long, mostly sideways move', () => {
    expect(swipeDirection(-100, 10)).toBe(1)
    expect(swipeDirection(100, 10)).toBe(-1)
    expect(swipeDirection(40, 0)).toBe(0)
    expect(swipeDirection(80, 70)).toBe(0)
  })
})
