import { describe, expect, it } from 'vitest'
import type { KeyboardCoordinateGetter } from '@dnd-kit/core'
import { jumpToNextTarget } from './keyboard'

type Args = Parameters<KeyboardCoordinateGetter>[1]
const rect = (top: number, height: number) => ({ top, left: 0, width: 300, height, bottom: top + height, right: 300 })

// A lifted card (centre y = 40) over Monday, whose row is taller (centre y = 60). Tuesday is below.
function press(code: string) {
  const rects = new Map([['mon', rect(0, 120)], ['tue', rect(130, 80)]])
  const context = {
    active: { id: 'card' },
    over: { id: 'mon' },
    collisionRect: rect(0, 80),
    droppableRects: rects,
    droppableContainers: { getEnabled: () => [{ id: 'mon' }, { id: 'tue' }] },
  }
  return jumpToNextTarget({ code, preventDefault() {} } as KeyboardEvent, { context } as unknown as Args)
}

describe('jumpToNextTarget', () => {
  it('moves to the next target, not the one the card is already over', () => {
    expect(press('ArrowDown')).toEqual({ x: 0, y: 130 }) // Tuesday's centre (170) minus half the card (40)
  })
  it('ignores other keys', () => {
    expect(press('KeyA')).toBeUndefined()
  })
})
