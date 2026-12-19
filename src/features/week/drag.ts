// Pure drag-and-drop rules for the Week tab (spec §4 drag table). No React, no Dexie.
// resolveDrop maps (what is dragged, where it lands) to one Action; applyAction runs it on the board.
import type { RotationSlot, Weekday, WeekPlan } from '../../db/types'
import type { TextKey } from '../../i18n'
import {
  addRecipe, hasContent, moveToWeekday, nextRecipeId, placeRecipe, removeRecipe, reorderRecipe, skipDay, swapDays, unskipDay,
} from '../../domain/rotation'

export type DragData =
  | { kind: 'tray'; recipeId: string }
  | { kind: 'day'; weekday: Weekday; recipeId: string }
  | { kind: 'rot'; weekday: Weekday; recipeId: string }

export type DropData =
  | { kind: 'day'; weekday: Weekday }
  | { kind: 'zone' }
  | { kind: 'rotDay'; weekday: Weekday }
  | { kind: 'rot'; weekday: Weekday; recipeId: string }

export type Action =
  | { type: 'place'; weekday: Weekday; recipeId: string }
  | { type: 'swap'; a: Weekday; b: Weekday; recipeId: string; toFree: boolean }
  | { type: 'skip'; weekday: Weekday }
  | { type: 'unskip'; weekday: Weekday }
  | { type: 'clear'; weekday: Weekday; recipeId: string }
  | { type: 'rotAdd'; weekday: Weekday; recipeId: string; index?: number }
  | { type: 'rotReorder'; weekday: Weekday; recipeId: string; from: number; to: number }
  | { type: 'rotMove'; from: Weekday; to: Weekday; recipeId: string; index?: number }
  | { type: 'rotRemove'; weekday: Weekday; recipeId: string }

export interface Board {
  plan: WeekPlan
  slots: RotationSlot[]
}

const listOf = (slots: readonly RotationSlot[], weekday: Weekday) => slots.find((s) => s.weekday === weekday)?.recipeIds ?? []

/** The drag table. Returns null when the drop changes nothing (outside any target, onto itself, or invalid). */
export function resolveDrop(board: Board, active: DragData, over: DropData | null): Action | null {
  if (!over) return null
  const free = (w: Weekday) => !hasContent(board.plan.days.find((d) => d.weekday === w))

  if (active.kind === 'tray') {
    if (over.kind === 'day') return { type: 'place', weekday: over.weekday, recipeId: active.recipeId }
    if (over.kind === 'rotDay' || over.kind === 'rot') {
      const ids = listOf(board.slots, over.weekday)
      if (ids.includes(active.recipeId)) return null
      const index = over.kind === 'rot' ? ids.indexOf(over.recipeId) : undefined
      return { type: 'rotAdd', weekday: over.weekday, recipeId: active.recipeId, index: index === -1 ? undefined : index }
    }
    return null
  }

  if (active.kind === 'day') {
    if (over.kind === 'zone') return { type: 'skip', weekday: active.weekday }
    if (over.kind === 'day' && over.weekday !== active.weekday) {
      return { type: 'swap', a: active.weekday, b: over.weekday, recipeId: active.recipeId, toFree: free(over.weekday) }
    }
    return null
  }

  // active.kind === 'rot'
  if (over.kind === 'zone') return { type: 'rotRemove', weekday: active.weekday, recipeId: active.recipeId }
  if (over.kind === 'rotDay' || over.kind === 'rot') {
    if (over.weekday === active.weekday) {
      if (over.kind === 'rotDay') return null
      const ids = listOf(board.slots, active.weekday)
      const from = ids.indexOf(active.recipeId)
      const to = ids.indexOf(over.recipeId)
      return from < 0 || to < 0 || from === to ? null : { type: 'rotReorder', weekday: active.weekday, recipeId: active.recipeId, from, to }
    }
    const ids = listOf(board.slots, over.weekday)
    const index = over.kind === 'rot' ? ids.indexOf(over.recipeId) : undefined
    return { type: 'rotMove', from: active.weekday, to: over.weekday, recipeId: active.recipeId, index: index === -1 ? undefined : index }
  }
  return null
}

function clearDay(plan: WeekPlan, weekday: Weekday): WeekPlan {
  return { ...plan, days: plan.days.map((d) => (d.weekday === weekday ? { weekday, status: 'planned' as const } : d)) }
}

export function applyAction(board: Board, a: Action): Board {
  switch (a.type) {
    case 'place': return { ...board, plan: placeRecipe(board.plan, a.weekday, a.recipeId) }
    case 'swap': return { ...board, plan: swapDays(board.plan, a.a, a.b) }
    case 'skip': return { ...board, plan: skipDay(board.plan, a.weekday) }
    case 'unskip': return { ...board, plan: unskipDay(board.plan, a.weekday) }
    case 'clear': return { ...board, plan: clearDay(board.plan, a.weekday) }
    case 'rotAdd': return { ...board, slots: addRecipe(board.slots, a.weekday, a.recipeId, a.index) }
    case 'rotReorder': return { ...board, slots: reorderRecipe(board.slots, a.weekday, a.from, a.to) }
    case 'rotMove': return { ...board, slots: moveToWeekday(board.slots, a.from, a.to, a.recipeId, a.index) }
    case 'rotRemove': return { ...board, slots: removeRecipe(board.slots, a.weekday, a.recipeId) }
  }
}

/** Toast and screen reader text for an action: an i18n key plus its params. */
export function describeAction(
  a: Action,
  recipeTitle: (id: string) => string,
  dayName: (w: Weekday) => string,
): { key: TextKey; params: Record<string, string | number> } {
  switch (a.type) {
    case 'place': return { key: 'week.moved.place', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.weekday) } }
    case 'swap':
      return a.toFree
        ? { key: 'week.moved.move', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.b) } }
        : { key: 'week.moved.swap', params: { a: dayName(a.a), b: dayName(a.b) } }
    case 'skip': return { key: 'week.moved.skip', params: { day: dayName(a.weekday) } }
    case 'unskip': return { key: 'week.moved.place', params: { recipe: '', day: dayName(a.weekday) } }
    case 'clear': return { key: 'week.moved.clear', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.weekday) } }
    case 'rotAdd': return { key: 'week.moved.rotAdd', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.weekday) } }
    case 'rotReorder': return { key: 'week.moved.rotReorder', params: { recipe: recipeTitle(a.recipeId), n: a.to + 1, day: dayName(a.weekday) } }
    case 'rotMove': return { key: 'week.moved.move', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.to) } }
    case 'rotRemove': return { key: 'week.moved.rotRemove', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.weekday) } }
  }
}

/** The recipe a day's dice moves to: the next entry after the current one in that weekday's list. */
export function shuffleTarget(slots: readonly RotationSlot[], weekday: Weekday, currentId: string | undefined): string | undefined {
  const slot = slots.find((s) => s.weekday === weekday)
  if (!slot || slot.recipeIds.length < 2) return undefined
  const at = currentId ? slot.recipeIds.indexOf(currentId) : -1
  if (at < 0) return nextRecipeId(slot)
  return slot.recipeIds[(at + 1) % slot.recipeIds.length]
}
