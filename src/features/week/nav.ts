// Pure helpers for week navigation on the board (weeks spec §4): offsets, range text, edge flipping. No React, no Dexie.
import type { DateKey } from '../../db/types'
import { weeksBetween } from '../../domain/weeks'

/** How long a dragged card rests at the screen edge before the board flips to the neighbouring week. */
export const EDGE_FLIP_MS = 600
/** Width of the edge zone in px. */
export const EDGE_PX = 28

/** Offset (0 = this week) of a week start. */
export const offsetOf = (currentWeekStart: string, weekStart: string): number => weeksBetween(currentWeekStart, weekStart)

/** Keep an offset inside the board: back to the first recorded week, ahead to the horizon. */
export const clampOffset = (offset: number, min: number, max: number): number => Math.min(Math.max(offset, min), max)

/** The title of a week by its distance: a fixed key for last, this and next week; "In N weeks" / "N weeks ago" (plural keys with a count) for the others. */
export function weekTitle(offset: number): { key: 'week.title.this' | 'week.title.next' | 'week.title.last'; count?: undefined } | { key: 'week.title.ahead' | 'week.title.ago'; count: number } {
  if (offset === 0) return { key: 'week.title.this' }
  if (offset === 1) return { key: 'week.title.next' }
  if (offset === -1) return { key: 'week.title.last' }
  return offset > 0 ? { key: 'week.title.ahead', count: offset } : { key: 'week.title.ago', count: -offset }
}

/** The name of a near week, else null. Prefer `weekTitle`. */
export const titleKey = (offset: number): 'week.title.this' | 'week.title.next' | 'week.title.last' | null =>
  offset === 0 ? 'week.title.this' : offset === 1 ? 'week.title.next' : offset === -1 ? 'week.title.last' : null

/** "4 to 10 Jan" as parts: the first date shows the month only when it differs from the last date's month. */
export function rangeParts(weekStart: DateKey, lastDay: DateKey): { sameMonth: boolean } {
  return { sameMonth: weekStart.slice(0, 7) === lastDay.slice(0, 7) }
}

/** Which screen edge the pointer rests at, if any. */
export function edgeSide(x: number, left: number, right: number, margin = EDGE_PX): 'left' | 'right' | null {
  if (x <= left + margin) return 'left'
  if (x >= right - margin) return 'right'
  return null
}

/** Whether holding at an edge may flip the board: never into the past (before `min`) and never past the horizon (`max`). */
export function canFlip(side: 'left' | 'right' | null, offset: number, min: number, max: number): boolean {
  if (side === 'left') return offset > min
  if (side === 'right') return offset < max
  return false
}

/** A sideways swipe: far enough, and clearly more sideways than up or down. Returns -1 (previous week), 1 (next week) or 0. */
export function swipeDirection(dx: number, dy: number, minPx = 60): -1 | 0 | 1 {
  if (Math.abs(dx) < minPx || Math.abs(dx) < 2 * Math.abs(dy)) return 0
  return dx > 0 ? -1 : 1
}
