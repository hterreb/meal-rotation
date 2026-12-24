import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type DragMoveEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { jumpToNextTarget } from './keyboard'
import { ShopThisWeek } from '../list'
import { RecipeViewer } from '../recipes'
import { LeftoverDetail, LogLeftoverSheet, PortionStepper } from '../leftovers'
import { AppHeader } from '../../components/AppHeader'
import { MenuSheet } from '../../components/MenuSheet'
import { Magnet } from '../../components/Magnet'
import { WandIcon } from '../../components/icons'
import { db } from '../../db/db'
import { fixDay, fixWeek, isPlanningTime, moveDayToWeek, placeNewRotationEntry, putUpcoming, releaseDay, releaseWeek, savePlan, savePlanAndSlots, setDayOutcome, undoDayOutcome } from '../../db/week'
import { markDayDone, moveTo, setBatchMultiplier, unmarkDayDone } from '../../db/leftovers'
import type { DateKey, IngredientLine, Leftover, Recipe, SuggestionFeedback, Weekday } from '../../db/types'
import { CATALOG } from '../../domain/catalog'
import { canPlanOn, sortEatNext, thawTonight, useItUp as leftoverSuggestionsFor, type LeftoverSuggestion } from '../../domain/leftovers'
import { addDays, firstWeekday, hasContent, isFreeDay, isoWeekday, toDateKey } from '../../domain/rotation'
import { rotationGaps } from '../../domain/balance'
import { bestDayForRecipe, fillMyWeek, pantryMatch, proposeSwap, suggestForFreeDays, type Reason, type SuggestInput, type Suggestion } from '../../domain/suggest'
import { dateOfDay, fixChanged, HORIZON_WEEKS, needsReview, type BoardWeek } from '../../domain/weeks'
import { formatDate, useT, weekdayName, type TextKey } from '../../i18n'
import { AwaySheet, PastWeekView, SomethingElseSheet, WeekReviewCard, WeeksOverview } from '../history'
import { DayRow, DayCardBody, LeftoverCardBody } from './DayRow'
import { MiniBody, RotationView } from './RotationView'
import { LeftoverTrayBody, Tray, TrayCardBody, type LeftoverTrayEntry, type TrayEntry, type TraySort } from './Tray'
import { applyAction, describeAction, eatByLimit, lateLeftover, resolveDrop, shuffleTarget, type Action, type Board, type DragData, type DropCtx, type DropData } from './drag'
import { buzz, useReducedMotion } from './parts'
import { WeekScore, formatScore } from '../nutrition'
import { useWeekData } from './useWeekData'
import { WeekNav } from './WeekNav'
import { canFlip, clampOffset, EDGE_FLIP_MS, edgeSide, offsetOf, rangeParts, swipeDirection, weekTitle } from './nav'
import './week.css'

const PERISHABLE = new Set(CATALOG.filter((c) => c.perishable).map((c) => c.id))
const ITEM_NAME = new Map(CATALOG.map((c) => [c.id, c.name]))
const UNDO_MS = 5000

type View = 'week' | 'rotation'

interface MenuItem {
  key: string
  label: string
  detail?: string
  weekday?: Weekday
  onSelect: () => MenuSpec | void
}
interface MenuSpec {
  title: string
  /** A plain line under the title (not an action). */
  note?: string
  items: MenuItem[]
}

interface Toast {
  text: string
  undoLabel: string
  announce: boolean
  /** Unset for a plain note (for example "Too late for this one"). */
  undo?: () => void
}

/** Portions sheet for a leftover day: lowers portionsPlanned, the rest stays in the list. */
function PortionsSheet({ title, value, max, onSave, onClose }: { title: string; value: number; max: number; onSave: (n: number) => void; onClose: () => void }) {
  const { t } = useT()
  const [n, setN] = useState(Math.min(Math.max(value, 1), max))
  return (
    <MenuSheet title={t('week.portions.title', { title })} onClose={onClose}>
      <div className="portions-pick">
        <PortionStepper value={n} onChange={setN} min={1} max={max} />
        <p className="portions-hint">{t('week.portions.hint')}</p>
        <button type="button" className="primary-btn" onClick={() => onSave(n)}>
          {t('week.portions.save')}
        </button>
      </div>
    </MenuSheet>
  )
}

/** Pointer position decides for mouse and touch (a miss is a miss); keyboard has no pointer, so nearest centre. */
const collision: CollisionDetection = (args) => (args.pointerCoordinates ? pointerWithin(args) : closestCenter(args))

function SkipZone({ drag, view, label }: { drag: DragData | null; view: View; label: string }) {
  const valid = !!drag && (view === 'week' ? drag.kind === 'day' : drag.kind === 'rot')
  const { setNodeRef, isOver } = useDroppable({ id: 'zone', data: { kind: 'zone' }, disabled: !valid })
  return (
    <div ref={setNodeRef} className={['zone', valid && 'is-on', valid && isOver && 'is-over'].filter(Boolean).join(' ')} aria-hidden={!valid}>
      {valid ? label : ''}
    </div>
  )
}

export function WeekTab({ onShowList }: { onShowList?: () => void }) {
  const [offset, setOffset] = useState(0)
  const data = useWeekData(Math.max(HORIZON_WEEKS, offset + 1))
  const { t, lang, plural } = useT()
  const reduced = useReducedMotion()
  const [view, setView] = useState<View>('week')
  const [trayOpen, setTrayOpen] = useState<boolean>()
  const [sort, setSort] = useState<TraySort>('fit')
  const [menu, setMenu] = useState<MenuSpec | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number>(undefined)
  const [drag, setDrag] = useState<DragData | null>(null)
  const [away, setAway] = useState(false)
  const [flip, setFlip] = useState<Weekday | null>(null)
  const [settle, setSettle] = useState<Set<string>>(new Set())
  const [missed, setMissed] = useState(false)
  const [shopOpen, setShopOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [leftoverOpen, setLeftoverOpen] = useState<string | null>(null)
  const [portionsFor, setPortionsFor] = useState<Weekday | null>(null)
  const [logFor, setLogFor] = useState<{ recipeId: string; title: string; weekday: Weekday; cookedOn: string; initialPortions: number } | null>(null)
  // ponytail: a dismissed leftover suggestion is remembered for this session only. Upgrade: a leftoverFeedback table (or a field on the leftover) keyed by leftoverId and weekday.
  const [dismissedLo, setDismissedLo] = useState<ReadonlySet<string>>(new Set())
  const [dockH, setDockH] = useState(140)
  const dockRef = useRef<HTMLDivElement>(null)
  const [overview, setOverview] = useState(false)
  const [awayFor, setAwayFor] = useState<DateKey | null>(null)
  const [elseFor, setElseFor] = useState<{ weekStart: string; weekday: Weekday } | null>(null)
  /** The week a drag started in (a day card dropped in another week moves across). */
  const [dragSrc, setDragSrc] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const edge = useRef<{ side: 'left' | 'right' | null; timer?: number }>({ side: null })
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const dragging = useRef(false)
  const prevWeek = useRef<string | undefined>(undefined)

  // The week on show. The rotation view always works on the current week.
  const minOffset = data && data.weeks.length ? offsetOf(data.plan.weekStart, data.weeks[0].weekStart) : 0
  const off = view === 'rotation' ? 0 : clampOffset(offset, minOffset, Infinity)
  const viewed: BoardWeek | undefined = data && (data.weeks.find((w) => w.weekStart === addDays(data.plan.weekStart, 7 * off)) ?? data.weeks.find((w) => w.stage === 'current'))
  const shown = viewed?.plan
  const stage = viewed?.stage
  const offRef = useRef(0)
  offRef.current = off
  const goTo = (n: number) => setOffset(clampOffset(n, minOffset, Infinity))

  const boardRef = useRef<Board | null>(null)
  boardRef.current = data && shown ? { plan: shown, slots: data.slots } : null

  // Week change slides the board 200 ms; with reduced motion it switches at once.
  useEffect(() => {
    const ws = viewed?.weekStart
    if (!ws) return
    const was = prevWeek.current
    prevWeek.current = ws
    if (!was || was === ws || reduced) return
    bodyRef.current?.animate?.([{ transform: `translateX(${was < ws ? '' : '-'}32px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' })
  }, [viewed?.weekStart, reduced])
  useEffect(() => () => window.clearTimeout(edge.current.timer), [])

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: jumpToNextTarget }),
  )

  // The dock slides away after the drag has started, so the lifted card keeps its start position.
  useEffect(() => {
    if (!drag) return setAway(false)
    const id = requestAnimationFrame(() => setAway(true))
    return () => cancelAnimationFrame(id)
  }, [drag])

  useEffect(() => {
    const el = dockRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setDockH(el.offsetHeight))
    ro.observe(el)
    setDockH(el.offsetHeight)
    return () => ro.disconnect()
  }, [data !== undefined])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // A toast would lie over a sheet that just opened, and not work there: close it. The log sheet opens with the tick's toast and covers it, so it keeps it.
  const sheetOpen = !!(menu || shopOpen || overview || awayFor || elseFor || openId || leftoverOpen || portionsFor)
  useEffect(() => {
    if (sheetOpen) setToast(null)
  }, [sheetOpen])

  // First run: the tray starts up. Decided once, so planning a day does not close it.
  const loaded = data !== undefined
  const startsEmpty = !data?.plan.days.some((d) => hasContent(d))
  useEffect(() => {
    if (loaded) setTrayOpen((cur) => cur ?? startsEmpty)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  const recipeMap = useMemo(() => new Map((data?.recipes ?? []).map((r) => [r.id, r])), [data?.recipes])
  const linesBy = useMemo(() => {
    const m = new Map<string, IngredientLine[]>()
    for (const l of data?.lines ?? []) {
      const list = m.get(l.recipeId)
      if (list) list.push(l)
      else m.set(l.recipeId, [l])
    }
    return m
  }, [data?.lines])
  const matchOf = useCallback(
    (id: string) => (data ? pantryMatch(linesBy.get(id) ?? [], data.inStock) : undefined),
    [linesBy, data],
  )

  const leftoverById = useMemo(() => new Map((data?.leftovers ?? []).map((l) => [l.id, l])), [data?.leftovers])
  const openLeftovers = useMemo(() => (data?.leftovers ?? []).filter((l) => !l.closedAt), [data?.leftovers])
  /** Leftovers on a day (any week) that is still to be cooked, today or later. Eaten and skipped days give their leftover back to the list (§8). */
  const plannedLeftovers = useMemo(() => {
    const out = new Set<string>()
    if (!data) return out
    const today = toDateKey(data.now)
    for (const p of data.allPlans) for (const d of p.days) if (d.leftoverId && d.status === 'planned' && addDays(p.weekStart, (d.weekday - firstWeekday(data.locale) + 7) % 7) >= today) out.add(d.leftoverId)
    return out
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  // Neighbouring weeks' boundary recipes: Sunday and the next Monday count as neighbours for variety.
  const edges = useMemo(() => {
    if (!data || !viewed) return undefined
    const first = firstWeekday(data.locale)
    const last = (((first + 5) % 7) + 1) as Weekday
    const at = (n: number, w: Weekday) => data.weeks.find((x) => x.weekStart === addDays(viewed.weekStart, n))?.plan.days.find((d) => d.weekday === w)?.recipeId
    return { before: at(-7, last), after: at(7, first) }
  }, [data, viewed])

  const suggestionsOn = data?.settings.suggestionsOn ?? true
  /** Suggestions on free days: the current and the next week only. Further out a free day just reads "Free day". */
  const suggestHere = suggestionsOn && (off === 0 || off === 1) && stage !== 'past'
  const input: SuggestInput | undefined = useMemo(
    () =>
      data && shown && {
        recipes: data.recipes, lines: data.lines, inStock: data.inStock, isPerishable: (id) => PERISHABLE.has(id), dayProfiles: data.profiles, plan: shown, feedback: data.feedback, lastCooked: data.lastCooked,
        firstWeekday: firstWeekday(data.locale), today: toDateKey(data.now), edges, cookedOnWeekday: data.cookedOnWeekday,
        ...(data.balance && { balance: data.balance }),
        ...(off >= 2 && { farWeek: true }),
        // Use-it-up leftovers: the current and the next week (spec §5).
        ...(off <= 1 && { leftovers: { locale: data.locale, today: toDateKey(data.now), leftovers: openLeftovers, planned: plannedLeftovers } }),
      },
    [data, shown, edges, off, openLeftovers, plannedLeftovers],
  )

  const suggestions = useMemo(() => {
    const map = new Map<Weekday, Suggestion>()
    if (!data || !input || !shown || !suggestHere || data.recipes.length === 0) return map
    for (const s of suggestForFreeDays(input)) {
      const dismissed = data.feedback.some((f) => f.weekStart === shown.weekStart && f.weekday === s.weekday && f.recipeId === s.recipeId && f.outcome === 'dismissed')
      if (!dismissed) map.set(s.weekday, s)
    }
    return map
  }, [data, input, shown, suggestHere])

  /**
   * One swap proposal for the week on show (nutrition spec §8): a recipe day that is planned, not past, not a fixed day of an upcoming week and not a leftover day.
   * Only with nutrition on; a dismissal is remembered in the feedback, so the next call proposes another pairing.
   */
  const swapProposal = useMemo(() => {
    if (!data || !input?.balance || !shown || !suggestHere) return undefined
    const first = firstWeekday(data.locale)
    const today = toDateKey(data.now)
    const swappable = shown.days
      .filter((d) => d.recipeId && !d.leftoverId && d.status === 'planned' && (stage === 'upcoming' ? d.origin === 'forecast' : addDays(shown.weekStart, (d.weekday - first + 7) % 7) >= today))
      .map((d) => d.weekday)
    return swappable.length ? proposeSwap(input, swappable) : undefined
  }, [data, input, shown, suggestHere, stage])

  const rotBalance = useMemo(() => (data?.balance ? rotationGaps(data.slots, data.balance) : undefined), [data?.balance, data?.slots])

  /** Use-it-up suggestions by weekday (§9): a pencil card on a free day, or a pencil line on the eat-by day's recipe. */
  const leftoverSuggestions = useMemo(() => {
    const map = new Map<Weekday, LeftoverSuggestion>()
    if (!data || !input?.leftovers || !shown || !suggestHere) return map
    for (const s of leftoverSuggestionsFor({ ...input.leftovers, plan: shown })) {
      if (!dismissedLo.has(`${s.leftoverId}:${s.weekday}`)) map.set(s.weekday, s)
    }
    return map
  }, [data, input, shown, suggestHere, dismissedLo])

  const topFits = useMemo(() => {
    const set = new Set<string>()
    if (!data || !input || !shown || !suggestionsOn) return set
    const free = shown.days.filter((d) => isFreeDay(d)).map((d) => d.weekday)
    if (free.length === 0) return set
    const planned = new Set(shown.days.filter((d) => d.recipeId).map((d) => d.recipeId!))
    const scored = data.recipes
      .filter((r) => !planned.has(r.id))
      .map((r) => ({ id: r.id, score: bestDayForRecipe(input, r.id, free)?.score ?? -1 }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score)
    for (const x of scored.slice(0, 3)) set.add(x.id)
    return set
  }, [data, input, shown, suggestionsOn])

  // A leftover drag has no recipe, so there is no best-fit day for it.
  const activeRecipeId = drag && 'recipeId' in drag && drag.recipeId ? drag.recipeId : undefined
  const bestWeekday = useMemo(() => {
    if (!data || !input || !shown || !suggestionsOn || !drag || !activeRecipeId) return undefined
    const days = shown.days.map((d) => d.weekday).filter((w) => !(drag.kind === 'day' && w === drag.weekday))
    // the rotation view shows weekdays, not dates: no day of it is over
    return bestDayForRecipe(view === 'rotation' ? { ...input, today: undefined } : input, activeRecipeId, days)?.weekday
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRecipeId, input, drag?.kind, view])

  if (!data || !input || !viewed || !shown) return <div className="week-wrap" />

  const { slots, recipes, settings } = data
  const plan = shown
  const upcoming = stage === 'upcoming' && view === 'week'
  const crossed = drag?.kind === 'day' && dragSrc !== null && dragSrc !== plan.weekStart
  const first = firstWeekday(data.locale)
  const order = Array.from({ length: 7 }, (_, i) => (((first - 1 + i) % 7) + 1) as Weekday)
  const dateOf = (w: Weekday) => addDays(plan.weekStart, (w - first + 7) % 7)
  const todayKey = toDateKey(data.now)
  const todayWeekday = isoWeekday(data.now)
  const dayName = (w: Weekday) => weekdayName(lang, w)
  const title = (id: string) => recipeMap.get(id)?.title ?? t('shell.recipeGone')
  const board: Board = { plan, slots }
  const dayOf = (w: Weekday) => plan.days.find((d) => d.weekday === w) ?? { weekday: w, status: 'planned' as const }
  const hasPlanned = plan.days.some((d) => hasContent(d))
  const freeDays = plan.days.filter((d) => isFreeDay(d) && dateOf(d.weekday) >= todayKey)
  const dropCtx: DropCtx = { leftovers: leftoverById, today: todayKey, dateOf }
  const leftoverTitle = (id: string) => leftoverById.get(id)?.title ?? t('shell.recipeGone')
  /** The name on a drag: recipe or leftover. */
  const dragTitle = (d: DragData) => (d.kind === 'leftover' ? leftoverTitle(d.leftoverId) : d.kind === 'day' && d.leftoverId ? leftoverTitle(d.leftoverId) : title(d.recipeId))
  const longDay = (key: string) => formatDate(lang, key, { weekday: 'long' })
  const lateText = (l: Leftover) => t('week.late', { day: longDay(eatByLimit(l) ?? '') })
  const open = trayOpen ?? false

  const leftoverReasonText = (s: LeftoverSuggestion): string => {
    const p = s.reason.params
    return t(s.reason.key, { ...p, portions: plural('leftovers.portions', s.portions), eatBy: p.eatBy ? longDay(String(p.eatBy)) : '' })
  }

  const reasonText = (r: Reason): string => {
    const p = { ...r.params }
    if (typeof p.weekday === 'number') p.weekday = dayName(p.weekday as Weekday)
    if (r.key === 'reason.usesUpShared') p.item = ITEM_NAME.get(String(p.itemId))?.[lang] ?? String(p.itemId)
    if (r.key === 'reason.notCookedLately' && p.days === 0) return t('week.reason.neverCooked')
    return t(`week.${r.key}` as TextKey, p)
  }

  // ---------- persistence, undo ----------
  async function persist(next: Board, prev: Board) {
    // An upcoming week stores only the days an edit changed (the rest stays forecast).
    if (next.plan !== prev.plan && next.plan.weekStart > data!.plan.weekStart) {
      await putUpcoming(next.plan.weekStart, fixChanged(prev.plan, next.plan, data!.weeks.find((w) => w.weekStart === next.plan.weekStart)?.stored))
      return
    }
    await savePlanAndSlots(next.plan !== prev.plan ? next.plan : undefined, next.slots !== prev.slots ? next.slots : undefined)
  }

  /** Put one week's stored row back exactly as it is now (the Undo of an edit to an upcoming week or a cross-week move). */
  function restoreOf(ws: string): () => Promise<void> {
    const was = data!.allPlans.find((p) => p.weekStart === ws)
    if (ws > data!.plan.weekStart) return () => putUpcoming(ws, was?.days ?? [])
    return async () => {
      if (was) await savePlan(was)
    }
  }

  function showToast(text: string, undo: (() => void) | undefined, opts: { undoLabel?: string; announce?: boolean } = {}) {
    window.clearTimeout(toastTimer.current)
    setToast({ text, undo, undoLabel: opts.undoLabel ?? t('week.undo'), announce: opts.announce ?? true })
    toastTimer.current = window.setTimeout(() => setToast(null), UNDO_MS)
  }

  /** An Undo that runs a plain async change and closes the toast. */
  const undoWith = (fn: () => Promise<void>) => () => {
    window.clearTimeout(toastTimer.current)
    setToast(null)
    fn().catch(() => showToast(t('week.error'), undefined))
  }
  const failed = () => showToast(t('week.error'), undefined)
  /** A write without a message of its own goes through here: when it fails, the toast says so. */
  const write = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
    } catch {
      failed()
    }
  }

  function flash(keys: string[]) {
    if (reduced) return
    setSettle(new Set(keys))
    window.setTimeout(() => setSettle(new Set()), 320)
  }

  async function addFeedback(rows: Omit<SuggestionFeedback, 'id' | 'weekStart'>[]): Promise<string[]> {
    const full = rows.map((r) => ({ ...r, id: crypto.randomUUID(), weekStart: plan.weekStart }))
    if (full.length) await db.suggestionFeedback.bulkAdd(full)
    return full.map((r) => r.id)
  }

  /** Run a board change, store it, and show the Undo toast. */
  const commit = (action: Action, opts: Parameters<typeof store>[1] = {}) => write(() => store(action, opts))

  async function store(action: Action, opts: { feedback?: Omit<SuggestionFeedback, 'id' | 'weekStart'>[]; announce?: boolean } = {}) {
    const prev = boardRef.current!
    const restore = upcoming ? restoreOf(plan.weekStart) : undefined
    let next = applyAction(prev, action)
    if (action.type === 'rotAdd') next = { ...next, plan: placeNewRotationEntry(next.plan, action.weekday, action.recipeId, toDateKey(data!.now), data!.locale) }
    if (next.plan === prev.plan && next.slots === prev.slots) return
    await persist(next, prev)
    const ids = await addFeedback(opts.feedback ?? [])
    const d = describeAction(action, title, dayName, leftoverTitle)
    showToast(t(d.key, d.params), () => void undo(prev, ids, restore), { announce: opts.announce })
    const keys: string[] = []
    if (action.type === 'place' || action.type === 'planLeftover') keys.push(`day:${action.weekday}`)
    if (action.type === 'swap') keys.push(`day:${action.a}`, `day:${action.b}`)
    if (action.type === 'rotAdd') keys.push(`mini:${action.weekday}:${action.recipeId}`)
    if (action.type === 'rotReorder') keys.push(`mini:${action.weekday}:${action.recipeId}`)
    if (action.type === 'rotMove') keys.push(`mini:${action.to}:${action.recipeId}`)
    flash(keys)
  }

  async function undo(prev: Board, feedbackIds: string[], restore?: () => Promise<void>) {
    window.clearTimeout(toastTimer.current)
    setToast(null)
    await write(async () => {
      if (restore) await restore()
      else await persist(prev, boardRef.current!)
      if (feedbackIds.length) await db.suggestionFeedback.bulkDelete(feedbackIds)
    })
  }

  /** Feedback to record when a card lands on a free day that carried a suggestion. */
  function replacedFeedback(action: Action) {
    type Row = Omit<SuggestionFeedback, 'id' | 'weekStart'>
    if (action.type === 'skip') {
      const rid = dayOf(action.weekday).recipeId
      return rid ? [{ weekday: action.weekday, recipeId: rid, outcome: 'skipped' as const }] : []
    }
    if (action.type === 'swap') {
      const rows: Row[] = [{ weekday: action.a, recipeId: action.recipeId, outcome: 'swapped' }]
      const other = dayOf(action.b).recipeId
      if (other && other !== action.recipeId) rows.push({ weekday: action.b, recipeId: other, outcome: 'swapped' })
      return rows
    }
    if (action.type === 'planLeftover') {
      const was = dayOf(action.weekday).recipeId
      return was ? [{ weekday: action.weekday, recipeId: was, outcome: 'replaced' as const }] : []
    }
    if (action.type !== 'place') return []
    const here = dayOf(action.weekday).recipeId
    if (here) return here !== action.recipeId ? [{ weekday: action.weekday, recipeId: here, outcome: 'replaced' as const }] : []
    const s = suggestions.get(action.weekday)
    return s && s.recipeId !== action.recipeId ? [{ weekday: action.weekday, recipeId: s.recipeId, outcome: 'replaced' as const }] : []
  }

  const run = (action: Action) => commit(action, { feedback: replacedFeedback(action) })

  // ---------- actions ----------
  async function shuffle(weekday: Weekday) {
    const d = dayOf(weekday)
    const to = shuffleTarget(slots, weekday, d.recipeId)
    if (!to) return
    buzz(10)
    setFlip(weekday)
    window.setTimeout(() => setFlip(null), 260)
    const prev = boardRef.current!
    await write(() => persist(applyAction(prev, { type: 'place', weekday, recipeId: to }), prev))
  }

  /** Accept a use-it-up suggestion: the free-day card or the swap line. Replacing a recipe records 'replaced' feedback for it. */
  async function acceptLeftover(weekday: Weekday) {
    const ls = leftoverSuggestions.get(weekday)
    if (!ls) return
    buzz(10)
    const action: Action = { type: 'planLeftover', weekday, leftoverId: ls.leftoverId, portions: ls.portions }
    await commit(action, { feedback: replacedFeedback(action) })
  }

  function dismissLeftover(weekday: Weekday) {
    const ls = leftoverSuggestions.get(weekday)
    if (ls) setDismissedLo((cur) => new Set(cur).add(`${ls.leftoverId}:${weekday}`))
  }

  async function accept(weekday: Weekday) {
    if (leftoverSuggestions.get(weekday)?.kind === 'free') return acceptLeftover(weekday)
    const s = suggestions.get(weekday)
    if (!s) return
    buzz(10)
    await commit({ type: 'place', weekday, recipeId: s.recipeId }, { feedback: [{ weekday, recipeId: s.recipeId, outcome: 'accepted' }] })
  }

  async function dismiss(weekday: Weekday) {
    if (leftoverSuggestions.get(weekday)?.kind === 'free') return dismissLeftover(weekday)
    const s = suggestions.get(weekday)
    if (s) await write(() => addFeedback([{ weekday, recipeId: s.recipeId, outcome: 'dismissed' }]))
  }

  /** Accept the swap: the day's recipe is replaced through the same commit as a drop, so Undo works. */
  async function acceptSwap() {
    const sw = swapProposal
    if (!sw) return
    buzz(10)
    const action: Action = { type: 'place', weekday: sw.weekday, recipeId: sw.toRecipeId }
    await commit(action, { feedback: [...replacedFeedback(action), { weekday: sw.weekday, recipeId: sw.toRecipeId, outcome: 'accepted' as const }] })
  }

  async function dismissSwap() {
    const sw = swapProposal
    if (sw) await write(() => addFeedback([{ weekday: sw.weekday, recipeId: sw.toRecipeId, outcome: 'dismissed' }]))
  }

  async function fill() {
    const { plan: filled, added, addedLeftovers } = fillMyWeek(input!)
    const count = added.length + addedLeftovers.length
    if (count === 0) return
    buzz(10)
    const prev = boardRef.current!
    const restore = upcoming ? restoreOf(plan.weekStart) : undefined
    await write(async () => {
      await persist({ ...prev, plan: filled }, prev)
      const ids = await addFeedback(added.map((s) => ({ weekday: s.weekday, recipeId: s.recipeId, outcome: 'accepted' as const })))
      showToast(t(count === 1 ? 'week.filled.one' : 'week.filled.other', { count }), () => void undo(prev, ids, restore), { undoLabel: t('week.undoAll') })
      flash([...added, ...addedLeftovers].map((s) => `day:${s.weekday}`))
    })
  }

  /** Cooked / Eaten tick (leftovers spec §1, §4). A cooked recipe day then asks "Any left over?". */
  async function tick(weekday: Weekday) {
    const d = dayOf(weekday)
    const lo = d.leftoverId ? leftoverById.get(d.leftoverId) : undefined
    const r = d.recipeId ? recipeMap.get(d.recipeId) : undefined
    const name = lo?.title ?? r?.title
    if (!name) return
    const ws = plan.weekStart
    try {
      if (d.status === 'cooked') {
        if (!(await unmarkDayDone(ws, weekday))) return showToast(t('week.done.keptLeftovers'), undefined)
        showToast(t('week.done.undone', { recipe: name }), undoWith(() => markDayDone(ws, weekday)))
        return
      }
      await markDayDone(ws, weekday)
      buzz(10)
      showToast(t(lo ? 'week.done.markedEaten' : 'week.done.markedCooked', { recipe: name }), undoWith(async () => {
        if (!(await unmarkDayDone(ws, weekday))) showToast(t('week.done.keptLeftovers'), undefined)
      }))
      if (r && !lo) {
        const extra = d.batchMultiplier && r.servings ? r.servings * (d.batchMultiplier - 1) : 0
        const cookedOn = dateOf(weekday) < addDays(todayKey, -7) ? addDays(todayKey, -7) : dateOf(weekday)
        setLogFor({ recipeId: r.id, title: r.title, weekday, cookedOn, initialPortions: Math.min(extra, 20) })
      }
    } catch {
      failed()
    }
  }

  async function thaw(l: Leftover) {
    try {
      await moveTo(l.id, 'fridge', todayKey)
      showToast(t('week.thaw.done', { title: l.title }), undefined)
    } catch {
      failed()
    }
  }

  async function savePortions(weekday: Weekday, n: number) {
    const prev = boardRef.current!
    const d = dayOf(weekday)
    const lo = d.leftoverId ? leftoverById.get(d.leftoverId) : undefined
    const restore = upcoming ? restoreOf(plan.weekStart) : undefined
    setPortionsFor(null)
    if (!lo || n === d.portionsPlanned) return
    const next: Board = { ...prev, plan: { ...prev.plan, days: prev.plan.days.map((x) => (x.weekday === weekday ? { ...x, portionsPlanned: n } : x)) } }
    await write(async () => {
      await persist(next, prev)
      showToast(t('week.moved.portions', { recipe: lo.title, portions: plural('leftovers.portions', n) }), () => void undo(prev, [], restore))
    })
  }

  async function batch(weekday: Weekday, to: 2 | 3 | undefined) {
    const d = dayOf(weekday)
    const r = recipeMap.get(d.recipeId ?? '')
    if (!r) return
    const was = d.batchMultiplier
    try {
      await setBatchMultiplier(plan.weekStart, weekday, to)
      showToast(t(`week.batch.done.${to ?? 1}` as TextKey, { recipe: r.title }), undoWith(() => setBatchMultiplier(plan.weekStart, weekday, was)))
    } catch {
      failed()
    }
  }

  /** The one place a drop or a menu choice goes through: run the drag table, or say why a leftover was refused. */
  function drop(active: DragData, over: DropData, announce = true): boolean {
    const action = resolveDrop(board, active, over, dropCtx)
    if (action) {
      void commit(action, { feedback: replacedFeedback(action), announce })
      return true
    }
    refuse(active, over, announce)
    return false
  }

  function refuse(active: DragData, over: DropData | null, announce: boolean) {
    const late = lateLeftover(board, active, over, dropCtx)
    if (late) showToast(lateText(late), undefined, { announce })
  }

  // ---------- weeks ahead ----------
  /** The name of a week by its distance: This week, Next week, In 3 weeks, 2 weeks ago. */
  const weekName = (ws: string): string => {
    const k = weekTitle(offsetOf(data.plan.weekStart, ws))
    return k.count === undefined ? t(k.key) : plural(k.key, k.count)
  }
  /** The dates of a week: "4 to 10 Jan" (the first date has no month when both dates share one). */
  const weekDates = (ws: string): string => {
    const end = addDays(ws, 6)
    const from = rangeParts(ws, end).sameMonth ? t('week.range.day', { d: formatDate(lang, ws, { day: 'numeric' }) }) : formatDate(lang, ws, { day: 'numeric', month: 'short' })
    return t('week.range', { from, to: formatDate(lang, end, { day: 'numeric', month: 'short' }) })
  }
  const stageToast = (text: string, restore: () => Promise<void>) => showToast(text, undoWith(restore))

  async function fixOne(w: Weekday, release: boolean) {
    const restore = restoreOf(plan.weekStart)
    try {
      await (release ? releaseDay : fixDay)(plan.weekStart, w, data!.now, data!.locale)
      stageToast(t(release ? 'week.released.day' : 'week.fixed.day', { day: dayName(w) }), restore)
    } catch {
      failed()
    }
  }

  async function fixAll(release: boolean) {
    const restore = restoreOf(plan.weekStart)
    try {
      await (release ? releaseWeek : fixWeek)(plan.weekStart, data!.now, data!.locale)
      stageToast(t(release ? 'week.released.week' : 'week.fixed.week'), restore)
    } catch {
      failed()
    }
  }

  /** Swap a day with a day of another week (the tap alternative to the cross-week drag). A refusal is a toast, never a silent no-op. */
  async function moveAcross(from: { weekStart: string; weekday: Weekday }, to: { weekStart: string; weekday: Weekday }, name: string) {
    const restores = [restoreOf(from.weekStart), restoreOf(to.weekStart)]
    try {
      await moveDayToWeek(from, to, data!.now, data!.locale)
    } catch {
      showToast(t('week.moveWeek.refused'), undefined)
      return
    }
    flash([`day:${to.weekday}`])
    showToast(t('week.moved.toWeek', { recipe: name, day: dayName(to.weekday), week: weekName(to.weekStart) }), undoWith(async () => {
      for (const r of restores) await r()
    }))
  }

  async function somethingElse(weekStart: string, weekday: Weekday, instead: { recipeId?: string; title: string }) {
    setElseFor(null)
    try {
      const snapshot = await setDayOutcome(weekStart, weekday, { other: instead }, data!.now, data!.locale)
      showToast(t('week.instead.saved', { title: instead.title }), undoWith(() => undoDayOutcome(weekStart, weekday, 'planned', snapshot, data!.now, data!.locale)))
    } catch {
      failed()
    }
  }

  async function backToPlanned(weekday: Weekday, name: string) {
    try {
      await setDayOutcome(plan.weekStart, weekday, 'planned', data!.now, data!.locale)
      showToast(t('week.planned.saved', { recipe: name }), undefined)
    } catch {
      failed()
    }
  }

  function weekMenu(): MenuSpec {
    const items: MenuItem[] = []
    if (stage === 'upcoming') {
      if (plan.days.some((d) => d.origin === 'forecast' && hasContent(d))) items.push({ key: 'fix', label: t('week.menu.fixWeek'), onSelect: () => void fixAll(false) })
      if (viewed!.stored?.days.length) items.push({ key: 'release', label: t('week.menu.release'), onSelect: () => void fixAll(true) })
    }
    items.push({ key: 'away', label: t('week.menu.away'), onSelect: () => setAwayFor(stage === 'current' ? todayKey : plan.weekStart) })
    return { title: weekName(plan.weekStart), items }
  }

  // ---------- menus (the tap alternative for every drag) ----------
  const openItem = (r: Recipe): MenuItem => ({ key: 'open', label: t('shell.openRecipe'), onSelect: () => setOpenId(r.id) })

  const dayDetail = (w: Weekday) => {
    const d = dayOf(w)
    if (d.leftoverId) return leftoverTitle(d.leftoverId)
    if (d.recipeId) return title(d.recipeId)
    return d.status === 'skipped' ? t('week.skipped') : t('week.menu.free')
  }

  const dayItem = (w: Weekday, onSelect: () => void): MenuItem => ({
    key: String(w),
    weekday: w,
    label: `${dayName(w)}, ${formatDate(lang, dateOf(w), { day: 'numeric', month: 'short' })}`,
    detail: dayDetail(w),
    onSelect,
  })

  function dayMenu(w: Weekday): MenuSpec {
    const d = dayOf(w)
    const lo = d.leftoverId ? leftoverById.get(d.leftoverId) : undefined
    const r = recipeMap.get(d.recipeId ?? '')
    const name = lo?.title ?? r?.title ?? ''
    const others = order.filter((x) => x !== w)
    const moveTargets = others.filter((x) => !hasContent(dayOf(x)))
    const swapTargets = others.filter((x) => hasContent(dayOf(x)))
    const items: MenuItem[] = []
    const active: DragData = { kind: 'day', weekday: w, recipeId: r?.id ?? '', ...(lo && { leftoverId: lo.id }) }
    // A day marked Something else: open, change it, or put it back on the plan.
    if (d.status === 'other') {
      if (r) items.push(openItem(r))
      items.push({ key: 'else', label: t('week.menu.somethingElse'), onSelect: () => setElseFor({ weekStart: plan.weekStart, weekday: w }) })
      items.push({ key: 'planned', label: t('week.menu.backToPlanned'), onSelect: () => void backToPlanned(w, name) })
      return { title: name, items }
    }
    // A done day only opens; the tick button undoes it.
    if (d.status === 'cooked') {
      if (lo) items.push({ key: 'open', label: t('week.menu.openLeftover'), onSelect: () => setLeftoverOpen(lo.id) })
      else if (r) items.push(openItem(r))
      return { title: name, items }
    }
    if (lo) {
      items.push({ key: 'open', label: t('week.menu.openLeftover'), onSelect: () => setLeftoverOpen(lo.id) })
      if (d.status === 'planned' && lo.portionsLeft > 1) items.push({ key: 'portions', label: t('week.menu.portions'), onSelect: () => setPortionsFor(w) })
    } else if (r) {
      items.push(openItem(r))
      const mult = d.batchMultiplier
      if (d.status === 'planned') {
        if (mult !== 2) items.push({ key: 'double', label: t('week.batch.double'), onSelect: () => void batch(w, 2) })
        if (mult !== 3) items.push({ key: 'triple', label: t('week.batch.triple'), onSelect: () => void batch(w, 3) })
        if (mult) items.push({ key: 'normal', label: t('week.batch.normal'), onSelect: () => void batch(w, undefined) })
      }
    }
    const swap = (x: Weekday) => () => void drop(active, { kind: 'day', weekday: x })
    if (moveTargets.length) items.push({ key: 'move', label: t('week.menu.moveTo'), onSelect: () => ({ title: t('week.menu.moveTitle', { recipe: name }), items: moveTargets.map((x) => dayItem(x, swap(x))) }) })
    if (swapTargets.length) items.push({ key: 'swap', label: t('week.menu.swapWith'), onSelect: () => ({ title: t('week.menu.swapTitle', { recipe: name }), items: swapTargets.map((x) => dayItem(x, swap(x))) }) })
    if (upcoming && hasContent(d) && d.origin === 'forecast') items.push({ key: 'fix', label: t('week.menu.fixDay'), onSelect: () => void fixOne(w, false) })
    if (upcoming && d.origin === 'fixed') items.push({ key: 'release', label: t('week.menu.release'), onSelect: () => void fixOne(w, true) })
    if (stage === 'current' && r && !lo && d.status === 'planned' && dateOf(w) <= todayKey) {
      items.push({ key: 'else', label: t('week.menu.somethingElse'), onSelect: () => setElseFor({ weekStart: plan.weekStart, weekday: w }) })
    }
    const weeksToMove = data!.weeks.filter((x) => x.stage !== 'past' && x.weekStart !== plan.weekStart)
    if (weeksToMove.length) {
      items.push({
        key: 'moveWeek',
        label: t('week.menu.moveWeek'),
        onSelect: () => ({
          title: t('week.menu.moveWeekTitle', { recipe: name }),
          items: weeksToMove.map<MenuItem>((x) => ({
            key: x.weekStart,
            label: weekName(x.weekStart),
            onSelect: () => ({
              title: t('week.menu.moveWeekDayTitle', { recipe: name, week: weekName(x.weekStart) }),
              items: order.map<MenuItem>((y) => {
                const there = x.plan.days.find((e) => e.weekday === y)
                const what = there?.leftoverId ? leftoverTitle(there.leftoverId) : there?.recipeId ? title(there.recipeId) : t('week.menu.free')
                return {
                  key: String(y),
                  weekday: y,
                  label: `${dayName(y)}, ${formatDate(lang, dateOfDay(x.weekStart, y, data!.locale), { day: 'numeric', month: 'short' })}`,
                  detail: what,
                  onSelect: () => void moveAcross({ weekStart: plan.weekStart, weekday: w }, { weekStart: x.weekStart, weekday: y }, name),
                }
              }),
            }),
          })),
        }),
      })
    }
    if (stage !== 'past' && dateOf(w) >= todayKey) items.push({ key: 'away', label: t('week.menu.away'), onSelect: () => setAwayFor(dateOf(w)) })
    items.push({ key: 'skip', label: t('week.menu.skip'), onSelect: () => void run({ type: 'skip', weekday: w }) })
    // ponytail: Remove from day is the pure `clear` action, so Undo restores the board like every other change. It gives the same result as unplanLeftover (db/leftovers.ts).
    items.push({ key: 'remove', label: t(lo ? 'week.menu.removeFromDay' : 'week.menu.remove'), onSelect: () => void run({ type: 'clear', weekday: w, recipeId: r?.id ?? '', ...(lo && { leftoverId: lo.id }) }) })
    return { title: name, items, note: d.balanced ? t('week.balanced.note') : undefined }
  }

  function leftoverTrayMenu(l: Leftover): MenuSpec {
    const days = order.filter((w) => canPlanOn(l, dateOf(w), todayKey))
    return {
      title: t('week.menu.planTitle', { recipe: l.title }),
      items: [
        { key: 'open', label: t('week.menu.openLeftover'), onSelect: () => setLeftoverOpen(l.id) },
        ...days.map((w) => dayItem(w, () => void drop({ kind: 'leftover', leftoverId: l.id }, { kind: 'day', weekday: w }))),
      ],
    }
  }

  function trayMenu(r: Recipe): MenuSpec {
    if (view === 'week') {
      return { title: t('week.menu.planTitle', { recipe: r.title }), items: [openItem(r), ...order.map((w) => dayItem(w, () => void run({ type: 'place', weekday: w, recipeId: r.id })))] }
    }
    const items = order
      .filter((w) => !(slots.find((s) => s.weekday === w)?.recipeIds ?? []).includes(r.id))
      .map<MenuItem>((w) => ({ key: String(w), weekday: w, label: dayName(w), onSelect: () => void run({ type: 'rotAdd', weekday: w, recipeId: r.id }) }))
    return { title: t('week.menu.addTitle', { recipe: r.title }), items: [openItem(r), ...items] }
  }

  function rotMenu(r: Recipe, w: Weekday): MenuSpec {
    const targets = order.filter((x) => x !== w && !(slots.find((s) => s.weekday === x)?.recipeIds ?? []).includes(r.id))
    const ids = slots.find((s) => s.weekday === w)?.recipeIds ?? []
    const at = ids.indexOf(r.id)
    const reorder = (to: number) => () => void run({ type: 'rotReorder', weekday: w, recipeId: r.id, from: at, to })
    const order_: MenuItem[] = []
    if (at > 0) order_.push({ key: 'up', label: t('week.menu.moveUp'), onSelect: reorder(at - 1) })
    if (at >= 0 && at < ids.length - 1) order_.push({ key: 'down', label: t('week.menu.moveDown'), onSelect: reorder(at + 1) })
    return {
      title: r.title,
      items: [
        openItem(r),
        ...order_,
        {
          key: 'move',
          label: t('week.menu.moveToWeekday'),
          onSelect: () => ({
            title: t('week.menu.moveTitle', { recipe: r.title }),
            items: targets.map<MenuItem>((x) => ({ key: String(x), weekday: x, label: dayName(x), onSelect: () => void run({ type: 'rotMove', from: w, to: x, recipeId: r.id }) })),
          }),
        },
        { key: 'remove', label: t('week.menu.remove'), onSelect: () => void run({ type: 'rotRemove', weekday: w, recipeId: r.id }) },
      ],
    }
  }

  // ---------- drag and drop ----------
  const dropOf = (e: { over: { data: { current?: unknown } } | null }): DropData | null => (e.over?.data.current as DropData | undefined) ?? null

  function clearEdge() {
    window.clearTimeout(edge.current.timer)
    edge.current = { side: null }
  }

  /** Resting at the left or right edge flips to the neighbouring week (never into the past, never past the horizon). */
  function flipEdge(side: 'left' | 'right') {
    if (!canFlip(side, offRef.current, 0, Infinity)) return
    goTo(offRef.current + (side === 'left' ? -1 : 1))
    edge.current.timer = window.setTimeout(() => flipEdge(side), EDGE_FLIP_MS)
  }

  function onDragMove(e: DragMoveEvent) {
    if (view !== 'week' || !wrapRef.current) return
    const ev = e.activatorEvent as Partial<MouseEvent> & Partial<TouchEvent>
    const x0 = ev.touches?.[0]?.clientX ?? ev.clientX
    if (x0 === undefined) return // keyboard: no pointer
    const rect = wrapRef.current.getBoundingClientRect()
    const side = edgeSide(x0 + e.delta.x, rect.left, rect.right)
    if (edge.current.side === side) return
    clearEdge()
    edge.current.side = side
    if (side) edge.current.timer = window.setTimeout(() => flipEdge(side), EDGE_FLIP_MS)
  }

  /** May the dragged day card land on this day of another week? */
  function crossValid(a: Extract<DragData, { kind: 'day' }>, w: Weekday): boolean {
    if (stage === 'past' || !dragSrc) return false
    const target = dayOf(w)
    if (target.status === 'cooked' || target.status === 'other') return false
    const srcDate = dateOfDay(dragSrc, a.weekday, data!.locale)
    return ([[a.leftoverId, dateOf(w)], [target.leftoverId, srcDate]] as const).every(([id, date]) => {
      const l = id ? leftoverById.get(id) : undefined
      return !l || canPlanOn(l, date, todayKey)
    })
  }

  function onDragStart(e: DragStartEvent) {
    dragging.current = true
    swipe.current = null
    setDragSrc(plan.weekStart)
    setDrag(e.active.data.current as DragData)
    setToast(null)
    setMissed(false)
    buzz(15)
  }

  function onDragEnd(e: DragEndEvent) {
    clearEdge()
    window.setTimeout(() => (dragging.current = false), 0)
    if (crossed && drag?.kind === 'day') {
      const over = dropOf(e)
      const name = dragTitle(drag)
      const from = { weekStart: dragSrc!, weekday: drag.weekday }
      setDrag(null)
      setDragSrc(null)
      if (over?.kind === 'day' && crossValid(drag, over.weekday)) {
        buzz(25)
        setMissed(false)
        void moveAcross(from, { weekStart: plan.weekStart, weekday: over.weekday }, name)
      } else {
        setMissed(true)
        if (over?.kind === 'day') showToast(t('week.moveWeek.refused'), undefined, { announce: false })
      }
      return
    }
    setDragSrc(null)
    const active = e.active.data.current as DragData
    const over = dropOf(e)
    const action = resolveDrop(board, active, over, dropCtx)
    setDrag(null)
    setMissed(!action)
    if (action) {
      buzz(25)
      void commit(action, { feedback: replacedFeedback(action), announce: false })
    } else refuse(active, over, false)
  }

  const targetName = (d: DropData | null) =>
    !d ? '' : d.kind === 'zone' ? t(view === 'week' ? 'week.target.skip' : 'week.target.remove') : dayName(d.weekday)

  const announcements: Announcements = {
    onDragStart: ({ active }) => t('week.ann.pickedUp', { recipe: dragTitle(active.data.current as DragData) }),
    onDragOver: ({ active, over }) => {
      const name = dragTitle(active.data.current as DragData)
      return over ? t('week.ann.over', { recipe: name, target: targetName(over.data.current as DropData) }) : t('week.ann.none', { recipe: name })
    },
    onDragEnd: ({ active, over }) => {
      const a = active.data.current as DragData
      const to = (over?.data.current as DropData | undefined) ?? null
      const action = resolveDrop(board, a, to, dropCtx)
      if (!action) {
        const late = lateLeftover(board, a, to, dropCtx)
        return late ? lateText(late) : t('week.ann.missed', { recipe: dragTitle(a) })
      }
      const d = describeAction(action, title, dayName, leftoverTitle)
      return t(d.key, d.params)
    },
    onDragCancel: ({ active }) => t('week.ann.cancelled', { recipe: dragTitle(active.data.current as DragData) }),
  }

  // ---------- tray ----------
  const daysOn = (id: string) => slots.filter((s) => s.recipeIds.includes(id)).map((s) => s.weekday).sort((a, b) => ((a - first + 7) % 7) - ((b - first + 7) % 7))
  const trayEntries: TrayEntry[] = [...recipes]
    .map((r) => ({ recipe: r, match: matchOf(r.id), days: daysOn(r.id), best: topFits.has(r.id), capsule: data.nutrition.capsuleOf(r.id) }))
    .sort((a, b) => {
      if (sort === 'pantry') {
        const ra = a.match && a.match.total ? a.match.have / a.match.total : -1
        const rb = b.match && b.match.total ? b.match.have / b.match.total : -1
        if (ra !== rb) return rb - ra
      } else if (a.best !== b.best) return a.best ? -1 : 1
      return a.recipe.title.localeCompare(b.recipe.title, lang)
    })

  /** Open leftovers that can still go on a day this week, eat-next order, planned ones left out. Rotation is recipes only. */
  const leftoverEntries: LeftoverTrayEntry[] =
    view !== 'week'
      ? []
      : sortEatNext(openLeftovers.filter((l) => !plannedLeftovers.has(l.id) && order.some((w) => canPlanOn(l, dateOf(w), todayKey)))).map((l) => ({
          leftover: l,
          recipe: l.recipeId ? recipeMap.get(l.recipeId) : undefined,
          capsule: l.recipeId ? data.nutrition.capsuleOf(l.recipeId) : undefined,
          eatBy: l.place === 'freezer' ? t('week.tray.inFreezer') : t('leftovers.eatBy', { day: formatDate(lang, eatByLimit(l) ?? '', { weekday: 'short' }) }),
        }))

  async function seed() {
    if (import.meta.env.DEV) {
      const { loadSampleData } = await import('../../dev/seed')
      await loadSampleData(data!.now, data!.locale)
    }
  }

  const range = `${formatDate(lang, plan.weekStart, { day: 'numeric', month: 'short' })} – ${formatDate(lang, addDays(plan.weekStart, 6), { day: 'numeric', month: 'short' })}`
  const showNudge = view === 'week' && off === 0 && isPlanningTime(data.now, plan.weekStart, settings.planningDay, data.locale) && slots.length > 0
  const lastWeek = data.weeks.find((w) => w.weekStart === addDays(data.plan.weekStart, -7))
  const shopWeek = view === 'rotation' ? data.plan.weekStart : plan.weekStart
  const canShop = view === 'rotation' || stage === 'current' || off === 1
  const showDock = view === 'rotation' || stage !== 'past'
  const sidewaysNext = (d: -1 | 1) => goTo(off + d)
  const overlayRecipe = drag && 'recipeId' in drag ? recipeMap.get(drag.recipeId) : undefined
  const overlayLeftover = drag?.kind === 'leftover' ? leftoverById.get(drag.leftoverId) : drag?.kind === 'day' && drag.leftoverId ? leftoverById.get(drag.leftoverId) : undefined
  const zoneLabel =
    drag && (drag.kind === 'day' || drag.kind === 'rot')
      ? t(drag.kind === 'day' ? 'week.zone.skip' : 'week.zone.remove', { day: dayName(drag.weekday) })
      : ''
  const dockPad = drag ? 108 : showDock ? dockH + 8 : 24

  return (
    <div ref={wrapRef} className="week-wrap" style={{ ['--dock-h' as string]: `${dockH}px` }}>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{ announcements, screenReaderInstructions: { draggable: t('week.ann.instructions') } }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragMove={onDragMove}
        onDragCancel={() => {
          clearEdge()
          dragging.current = false
          setDrag(null)
          setDragSrc(null)
          setMissed(true)
        }}
      >
        <div className="board" style={{ paddingBottom: dockPad }}>
          <header className="board-head">
            {view === 'week' ? (
              <WeekNav
                title={weekName(plan.weekStart)}
                dates={weekDates(plan.weekStart)}
                onTitle={() => setOverview(true)}
                canPrev={off > minOffset}
                canNext
                onPrev={() => sidewaysNext(-1)}
                onNext={() => sidewaysNext(1)}
                onToday={off !== 0 ? () => goTo(0) : undefined}
                onMenu={stage === 'current' || stage === 'upcoming' ? () => setMenu(weekMenu()) : undefined}
              />
            ) : (
              <AppHeader title={t('tab.week')} sub={range} />
            )}
            {view === 'week' && stage !== 'past' && data.balance && <WeekScore days={plan.days} balance={data.balance} />}
            <div className="board-tools">
              <div className="seg" role="group" aria-label={t('week.view.label')}>
                {(['week', 'rotation'] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={view === v} className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
                    {t(`week.view.${v}`)}
                  </button>
                ))}
              </div>
              {view === 'week' && stage !== 'past' && suggestionsOn && freeDays.length > 0 && (recipes.length > 0 || openLeftovers.length > 0) && (
                <button type="button" className="pencil-btn" onClick={() => void fill()}>
                  <WandIcon />
                  {t('week.fill')}
                </button>
              )}
            </div>
          </header>

          {view === 'week' && off === 0 && lastWeek && needsReview(lastWeek.plan, todayKey) && (
            <WeekReviewCard week={lastWeek} onFix={() => goTo(-1)} onToast={(text, undo) => showToast(text, undo)} />
          )}

          {view === 'week' && off === 0 && !hasPlanned && <p className="hint">{t('week.empty')}</p>}
          {view === 'week' && stage === 'upcoming' && plan.days.some((d) => d.origin === 'forecast' && hasContent(d)) && <p className="hint">{t('week.forecast.note')}</p>}

          {view === 'week' && stage === 'past' ? (
            <div ref={bodyRef} className="week-body">
              <PastWeekView
                week={viewed}
                todayKey={todayKey}
                locale={data.locale}
                recipes={recipeMap}
                leftovers={leftoverById}
                batches={data.batches}
                balance={data.balance}
                onOpenRecipe={(id) => setOpenId(id)}
                onToast={(text, undo) => showToast(text, undo)}
              />
            </div>
          ) : view === 'week' ? (
            <div
              ref={bodyRef}
              className="days week-body"
              onPointerDown={(e) => {
                if (e.pointerType === 'touch' && !dragging.current) swipe.current = { x: e.clientX, y: e.clientY }
              }}
              onPointerUp={(e) => {
                const s0 = swipe.current
                swipe.current = null
                if (!s0 || dragging.current) return
                const d = swipeDirection(e.clientX - s0.x, e.clientY - s0.y)
                if (d) goTo(off + d)
              }}
              onPointerCancel={() => (swipe.current = null)}
            >
              {order.map((w) => {
                const d = dayOf(w)
                const recipe = d.recipeId ? recipeMap.get(d.recipeId) : undefined
                const lo = d.leftoverId ? leftoverById.get(d.leftoverId) : undefined
                const s = suggestions.get(w)
                const sr = s && recipeMap.get(s.recipeId)
                const ls = leftoverSuggestions.get(w)
                const lso = ls && leftoverById.get(ls.leftoverId)
                // A leftover suggestion on a free day beats the recipe suggestion for that day.
                const ghost = ls?.kind === 'free' && lso
                  ? { recipe: lso.recipeId ? recipeMap.get(lso.recipeId) : undefined, title: lso.title, reason: leftoverReasonText(ls), leftover: true }
                  : s && sr ? { recipe: sr, title: sr.title, reason: reasonText(s.reason) } : undefined
                const capsuleId = d.recipeId ?? lo?.recipeId
                const sw = swapProposal && swapProposal.weekday === w && recipe ? swapProposal : undefined
                const swapNames = sw ? { day: dayName(w), from: title(sw.fromRecipeId), to: title(sw.toRecipeId), before: formatScore(sw.scoreBefore, lang), after: formatScore(sw.scoreAfter, lang) } : undefined
                const swapLine = ls?.kind === 'swap' && lso && recipe ? { title: lso.title, reason: leftoverReasonText(ls) } : undefined
                return (
                  <DayRow
                    key={w}
                    weekday={w}
                    date={dateOf(w)}
                    today={dateOf(w) === todayKey}
                    past={dateOf(w) < todayKey}
                    day={recipe ? d : { ...d, recipeId: undefined }}
                    recipe={recipe}
                    match={recipe ? matchOf(recipe.id) : undefined}
                    leftover={lo}
                    ghost={ghost}
                    swapLine={swapLine}
                    capsule={capsuleId ? data.nutrition.capsuleOf(capsuleId) : undefined}
                    balanceSwap={swapNames && !swapLine ? { text: t('week.swap.line', swapNames), acceptLabel: t('week.swap.accept', swapNames), dismissLabel: t('week.suggest.dismiss', { day: dayName(w) }) } : undefined}
                    onBalanceAccept={() => void acceptSwap()}
                    onBalanceDismiss={() => void dismissSwap()}
                    validDrop={!!drag && (crossed && drag.kind === 'day' ? crossValid(drag, w) : resolveDrop(board, drag, { kind: 'day', weekday: w }, dropCtx) !== null)}
                    canTick={stage === 'current' && dateOf(w) <= todayKey && (!!recipe || !!lo) && d.status !== 'skipped' && d.status !== 'other'}
                    thaw={!!lo && d.status === 'planned' && thawTonight(lo, data.allPlans, todayKey, data.locale)}
                    suggestionsOn={suggestionsOn}
                    origin={stage === 'upcoming' ? d.origin : undefined}
                    instead={d.status === 'other' ? d.cookedInstead?.title : undefined}
                    originHere={dragSrc === null || dragSrc === plan.weekStart}
                    canShuffle={!!shuffleTarget(slots, w, d.recipeId)}
                    flipping={flip === w}
                    settling={settle.has(`day:${w}`)}
                    star={bestWeekday === w}
                    drag={drag}
                    onShuffle={() => void shuffle(w)}
                    onOpen={() => (recipe ? setOpenId(recipe.id) : lo && setLeftoverOpen(lo.id))}
                    onMenu={() => setMenu(dayMenu(w))}
                    onAccept={() => void accept(w)}
                    onDismiss={() => void dismiss(w)}
                    onTick={() => void tick(w)}
                    onThaw={() => lo && void thaw(lo)}
                    onSwapAccept={() => void acceptLeftover(w)}
                    onSwapDismiss={() => dismissLeftover(w)}
                    onUnskip={() => void write(() => persist(applyAction(boardRef.current!, { type: 'unskip', weekday: w }), boardRef.current!))}
                  />
                )
              })}
            </div>
          ) : (
            <RotationView
              order={order}
              slots={slots}
              profiles={data.profiles}
              recipes={recipeMap}
              todayWeekday={todayWeekday}
              bestWeekday={bestWeekday}
              drag={drag}
              settle={settle}
              balance={rotBalance}
              onOpen={(r) => setOpenId(r.id)}
              onMenu={(r, w) => setMenu(rotMenu(r, w))}
            />
          )}

          {showNudge && (
            <button type="button" className="pencil-btn nudge" onClick={() => goTo(1)}>
              {t('week.nudge')}
            </button>
          )}
        </div>

        <div className="zone-wrap">
          <SkipZone drag={away && !crossed ? drag : null} view={view} label={zoneLabel} />
        </div>

        <div ref={dockRef} className={['dock', away && 'is-away'].filter(Boolean).join(' ')} hidden={!showDock}>
          <Tray
            leftovers={leftoverEntries}
            onTapLeftover={(l) => setLeftoverOpen(l.id)}
            onPlanLeftover={(l) => setMenu(leftoverTrayMenu(l))}
            entries={trayEntries}
            open={open}
            sort={sort}
            onToggle={() => setTrayOpen(!open)}
            onSort={setSort}
            onTap={(r) => setOpenId(r.id)}
            onPlan={(r) => setMenu(trayMenu(r))}
            empty={
              <>
                <span>{t('week.tray.empty')}</span>
                {import.meta.env.DEV && (
                  <button type="button" className="pencil-btn" onClick={() => void seed()}>
                    {t('week.dev.seed')}
                  </button>
                )}
              </>
            }
          />
          {canShop && (
            <div className="dock-cta">
              <button type="button" className="primary-btn" onClick={() => setShopOpen(true)}>
                {t(view === 'week' && off === 1 ? 'week.shopNext' : 'week.shop')}
              </button>
            </div>
          )}
        </div>

        <DragOverlay dropAnimation={reduced || !missed ? null : { duration: 200, easing: 'ease-out' }} zIndex={80}>
          {drag?.kind === 'leftover' && overlayLeftover ? (
            <div className="tray-card is-lifted">
              <LeftoverTrayBody entry={{ leftover: overlayLeftover, recipe: overlayLeftover.recipeId ? recipeMap.get(overlayLeftover.recipeId) : undefined, eatBy: leftoverEntries.find((e) => e.leftover.id === overlayLeftover.id)?.eatBy ?? '' }} />
            </div>
          ) : drag?.kind === 'day' && overlayLeftover ? (
            <div className="card is-lifted">
              <LeftoverCardBody leftover={overlayLeftover} recipe={overlayLeftover.recipeId ? recipeMap.get(overlayLeftover.recipeId) : undefined} portions={dayOf(drag.weekday).portionsPlanned ?? overlayLeftover.portionsLeft} />
            </div>
          ) : drag && overlayRecipe ? (
            drag.kind === 'tray' ? (
              <div className="tray-card is-lifted">
                <TrayCardBody entry={{ recipe: overlayRecipe, match: matchOf(overlayRecipe.id), days: daysOn(overlayRecipe.id), best: false, capsule: data.nutrition.capsuleOf(overlayRecipe.id) }} />
              </div>
            ) : drag.kind === 'day' ? (
              <div className="card is-lifted">
                <DayCardBody recipe={overlayRecipe} match={matchOf(overlayRecipe.id)} capsule={data.nutrition.capsuleOf(overlayRecipe.id)} />
              </div>
            ) : (
              <div className="mini is-lifted">
                <MiniBody recipe={overlayRecipe} />
              </div>
            )
          ) : null}
        </DragOverlay>
      </DndContext>

      {toast && (
        <div className="toast" role="status" aria-live={toast.announce ? 'polite' : 'off'} style={{ bottom: (showDock ? dockH : 0) + 12 }}>
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" onClick={toast.undo}>
              {toast.undoLabel}
            </button>
          )}
        </div>
      )}

      {shopOpen && <ShopThisWeek weekStart={shopWeek} onClose={() => setShopOpen(false)} onShowList={onShowList} />}

      {overview && (
        <WeeksOverview
          weeks={data.weeks}
          currentWeekStart={data.plan.weekStart}
          todayKey={todayKey}
          locale={data.locale}
          recipes={recipeMap}
          leftovers={leftoverById}
          onOpenWeek={(ws) => {
            setOverview(false)
            setView('week')
            setOffset(offsetOf(data.plan.weekStart, ws))
          }}
          onClose={() => setOverview(false)}
        />
      )}

      {awayFor && (
        <AwaySheet
          initialFrom={awayFor}
          today={todayKey}
          onClose={() => setAwayFor(null)}
          onSaved={(count) => {
            setAwayFor(null)
            showToast(count > 0 ? t(count === 1 ? 'week.away.saved.one' : 'week.away.saved.other', { count }) : t('week.away.none'), undefined)
          }}
        />
      )}

      {elseFor && (
        <SomethingElseSheet
          plannedTitle={title(data.weeks.find((w) => w.weekStart === elseFor.weekStart)?.plan.days.find((d) => d.weekday === elseFor.weekday)?.recipeId ?? '')}
          recipes={recipes}
          onSave={(instead) => void somethingElse(elseFor.weekStart, elseFor.weekday, instead)}
          onClose={() => setElseFor(null)}
        />
      )}

      {openId && <RecipeViewer recipeId={openId} onClose={() => setOpenId(null)} />}

      {leftoverOpen && <LeftoverDetail leftoverId={leftoverOpen} onClose={() => setLeftoverOpen(null)} />}

      {logFor && (
        <LogLeftoverSheet
          mode="after"
          recipeId={logFor.recipeId}
          title={logFor.title}
          weekStart={plan.weekStart}
          weekday={logFor.weekday}
          cookedOn={logFor.cookedOn}
          initialPortions={logFor.initialPortions}
          onSaved={() => {
            // The tick's Undo would now undo a day that has leftovers logged: drop it.
            window.clearTimeout(toastTimer.current)
            setToast(null)
          }}
          onClose={() => setLogFor(null)}
        />
      )}

      {portionsFor && dayOf(portionsFor).leftoverId && leftoverById.get(dayOf(portionsFor).leftoverId!) && (
        <PortionsSheet
          title={leftoverTitle(dayOf(portionsFor).leftoverId!)}
          value={dayOf(portionsFor).portionsPlanned ?? 1}
          max={leftoverById.get(dayOf(portionsFor).leftoverId!)!.portionsLeft}
          onSave={(n) => void savePortions(portionsFor, n)}
          onClose={() => setPortionsFor(null)}
        />
      )}

      {menu && (
        <MenuSheet title={menu.title} onClose={() => setMenu(null)}>
          {menu.note && <p className="menu-note">{menu.note}</p>}
          <ul className="menu-list">
            {menu.items.map((it) => (
              <li key={it.key}>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    const next = it.onSelect()
                    setMenu(next ?? null)
                  }}
                >
                  {it.weekday && <Magnet weekday={it.weekday} size="sm" />}
                  <span className="menu-label">{it.label}</span>
                  {it.detail && <span className="menu-detail">{it.detail}</span>}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="menu-cancel" onClick={() => setMenu(null)}>
            {t('week.menu.cancel')}
          </button>
        </MenuSheet>
      )}
    </div>
  )
}
