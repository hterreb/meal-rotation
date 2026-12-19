// Pure drag-and-drop rules for the Week tab (spec §4 drag table). No React, no Dexie.
// resolveDrop maps (what is dragged, where it lands) to one Action; applyAction runs it on the board.
import type { DateKey, Leftover, RotationSlot, Weekday, WeekPlan } from '../../db/types'
import type { TextKey } from '../../i18n'
import { canPlanOn } from '../../domain/leftovers'
import {
  addRecipe, hasContent, moveToWeekday, nextRecipeId, placeRecipe, removeRecipe, reorderRecipe, skipDay, swapDays, unskipDay,
} from '../../domain/rotation'

export type DragData =
  | { kind: 'tray'; recipeId: string }
  /** A leftover card from the tray (leftovers spec §7, §8). */
  | { kind: 'leftover'; leftoverId: string }
  /** A day card. A leftover day carries its leftoverId and has no recipeId (''). */
  | { kind: 'day'; weekday: Weekday; recipeId: string; leftoverId?: string }
  | { kind: 'rot'; weekday: Weekday; recipeId: string }

export type DropData =
  | { kind: 'day'; weekday: Weekday }
  | { kind: 'zone' }
  | { kind: 'rotDay'; weekday: Weekday }
  | { kind: 'rot'; weekday: Weekday; recipeId: string }

export type Action =
  | { type: 'place'; weekday: Weekday; recipeId: string }
  /** All remaining portions of a leftover on a day; replaces what was there. */
  | { type: 'planLeftover'; weekday: Weekday; leftoverId: string; portions: number }
  /** `leftoverId` is set when the card on `a` is a leftover (recipeId is then ''). */
  | { type: 'swap'; a: Weekday; b: Weekday; recipeId: string; toFree: boolean; leftoverId?: string }
  | { type: 'skip'; weekday: Weekday }
  | { type: 'unskip'; weekday: Weekday }
  | { type: 'clear'; weekday: Weekday; recipeId: string; leftoverId?: string }
  | { type: 'rotAdd'; weekday: Weekday; recipeId: string; index?: number }
  | { type: 'rotReorder'; weekday: Weekday; recipeId: string; from: number; to: number }
  | { type: 'rotMove'; from: Weekday; to: Weekday; recipeId: string; index?: number }
  | { type: 'rotRemove'; weekday: Weekday; recipeId: string }

export interface Board {
  plan: WeekPlan
  slots: RotationSlot[]
}

/** What a leftover drop needs to know: all leftovers by id, today, and the date of a weekday in this week. */
export interface DropCtx {
  leftovers: ReadonlyMap<string, Leftover>
  today: DateKey
  dateOf: (w: Weekday) => DateKey
}

/** The last day the guidance allows; unset in the freezer. Planning never uses a later user date. */
export function eatByLimit(l: Pick<Leftover, 'eatBy' | 'guidanceEatBy'>): DateKey | undefined {
  const dates = [l.eatBy, l.guidanceEatBy].filter((d): d is DateKey => !!d)
  return dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : undefined
}

/** Leftovers a drop would put on a day, with the date: the dragged one and, in a swap, the one on the other day. */
function movedLeftovers(board: Board, active: DragData, over: DropData, ctx: DropCtx): { leftover: Leftover; date: DateKey }[] {
  if (over.kind !== 'day') return []
  const out: { leftover: Leftover; date: DateKey }[] = []
  const add = (id: string | undefined, w: Weekday) => {
    const l = id ? ctx.leftovers.get(id) : undefined
    if (l) out.push({ leftover: l, date: ctx.dateOf(w) })
  }
  if (active.kind === 'leftover') add(active.leftoverId, over.weekday)
  if (active.kind === 'day' && active.weekday !== over.weekday) {
    add(active.leftoverId, over.weekday)
    add(board.plan.days.find((d) => d.weekday === over.weekday)?.leftoverId, active.weekday)
  }
  return out
}

/** The leftover a drop is refused for, when its day is after its eat-by date (the UI says "Too late for this one"). Past days refuse silently. */
export function lateLeftover(board: Board, active: DragData, over: DropData | null, ctx?: DropCtx): Leftover | undefined {
  if (!over || !ctx) return undefined
  return movedLeftovers(board, active, over, ctx).find(({ leftover, date }) => {
    const limit = eatByLimit(leftover)
    return leftover.place !== 'freezer' && date >= ctx.today && !!limit && date > limit
  })?.leftover
}

const listOf = (slots: readonly RotationSlot[], weekday: Weekday) => slots.find((s) => s.weekday === weekday)?.recipeIds ?? []

/** The drag table. Returns null when the drop changes nothing (outside any target, onto itself, or invalid). */
export function resolveDrop(board: Board, active: DragData, over: DropData | null, ctx?: DropCtx): Action | null {
  if (!over) return null
  const free = (w: Weekday) => !hasContent(board.plan.days.find((d) => d.weekday === w))
  const done = (w: Weekday) => board.plan.days.find((d) => d.weekday === w)?.status === 'cooked'

  // A done day is neither dragged nor dropped on: what was eaten or cooked stays on its day.
  if (over.kind === 'day' && done(over.weekday)) return null
  if (active.kind === 'day' && done(active.weekday)) return null

  // A leftover on a day it cannot be eaten on (too late, or in the past) is refused, whether it comes from the tray or from a day card.
  if (ctx && movedLeftovers(board, active, over, ctx).some(({ leftover, date }) => !canPlanOn(leftover, date, ctx.today))) return null

  if (active.kind === 'leftover') {
    const l = ctx?.leftovers.get(active.leftoverId)
    if (over.kind !== 'day' || !l) return null
    return { type: 'planLeftover', weekday: over.weekday, leftoverId: l.id, portions: l.portionsLeft }
  }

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
      return { type: 'swap', a: active.weekday, b: over.weekday, recipeId: active.recipeId, toFree: free(over.weekday), ...(active.leftoverId && { leftoverId: active.leftoverId }) }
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

function placeLeftover(plan: WeekPlan, weekday: Weekday, leftoverId: string, portions: number): WeekPlan {
  const day = { weekday, leftoverId, portionsPlanned: portions, status: 'planned' as const }
  return { ...plan, days: plan.days.some((d) => d.weekday === weekday) ? plan.days.map((d) => (d.weekday === weekday ? day : d)) : [...plan.days, day].sort((a, b) => a.weekday - b.weekday) }
}

function clearDay(plan: WeekPlan, weekday: Weekday): WeekPlan {
  return { ...plan, days: plan.days.map((d) => (d.weekday === weekday ? { weekday, status: 'planned' as const } : d)) }
}

export function applyAction(board: Board, a: Action): Board {
  switch (a.type) {
    case 'place': return { ...board, plan: placeRecipe(board.plan, a.weekday, a.recipeId) }
    case 'planLeftover': return { ...board, plan: placeLeftover(board.plan, a.weekday, a.leftoverId, a.portions) }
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
  leftoverTitle: (id: string) => string = () => '',
): { key: TextKey; params: Record<string, string | number> } {
  switch (a.type) {
    case 'place': return { key: 'week.moved.place', params: { recipe: recipeTitle(a.recipeId), day: dayName(a.weekday) } }
    case 'planLeftover': return { key: 'week.moved.place', params: { recipe: leftoverTitle(a.leftoverId), day: dayName(a.weekday) } }
    case 'swap':
      return a.toFree
        ? { key: 'week.moved.move', params: { recipe: a.leftoverId ? leftoverTitle(a.leftoverId) : recipeTitle(a.recipeId), day: dayName(a.b) } }
        : { key: 'week.moved.swap', params: { a: dayName(a.a), b: dayName(a.b) } }
    case 'skip': return { key: 'week.moved.skip', params: { day: dayName(a.weekday) } }
    case 'unskip': return { key: 'week.moved.place', params: { recipe: '', day: dayName(a.weekday) } }
    case 'clear': return { key: 'week.moved.clear', params: { recipe: a.leftoverId ? leftoverTitle(a.leftoverId) : recipeTitle(a.recipeId), day: dayName(a.weekday) } }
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
