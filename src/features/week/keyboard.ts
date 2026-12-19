import type { KeyboardCoordinateGetter } from '@dnd-kit/core'

const ARROWS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']

/**
 * Arrow keys jump the lifted card to the nearest drop target in that direction.
 * Returns the top-left the card should take, centred on the target, so collision detection picks it.
 * The target the card is already over is skipped: with tall cards its centre can sit below the card's.
 */
export const jumpToNextTarget: KeyboardCoordinateGetter = (event, { context: { active, over, droppableRects, droppableContainers, collisionRect } }) => {
  if (!ARROWS.includes(event.code)) return undefined
  event.preventDefault()
  if (!active || !collisionRect) return undefined
  const cx = collisionRect.left + collisionRect.width / 2
  const cy = collisionRect.top + collisionRect.height / 2
  let best: { x: number; y: number; score: number } | undefined
  for (const c of droppableContainers.getEnabled()) {
    if (c.id === over?.id) continue
    const r = droppableRects.get(c.id)
    if (!r) continue
    const tx = r.left + r.width / 2
    const ty = r.top + r.height / 2
    const dx = tx - cx
    const dy = ty - cy
    const vertical = event.code === 'ArrowDown' || event.code === 'ArrowUp'
    const along = vertical ? (event.code === 'ArrowDown' ? dy : -dy) : event.code === 'ArrowRight' ? dx : -dx
    if (along < 8) continue
    const score = along + 3 * Math.abs(vertical ? dx : dy)
    if (!best || score < best.score) best = { x: tx - collisionRect.width / 2, y: ty - collisionRect.height / 2, score }
  }
  return best && { x: best.x, y: best.y }
}
