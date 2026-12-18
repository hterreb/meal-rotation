import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDroppable, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { jumpToNextTarget } from './keyboard'
import { ShopThisWeek } from '../list'
import { RecipeViewer } from '../recipes'
import { AppHeader } from '../../components/AppHeader'
import { MenuSheet } from '../../components/MenuSheet'
import { Magnet } from '../../components/Magnet'
import { WandIcon } from '../../components/icons'
import { db } from '../../db/db'
import { isPlanningTime, placeNewRotationEntry, proposeNext, savePlan, savePlanAndSlots } from '../../db/week'
import type { IngredientLine, Recipe, SuggestionFeedback, Weekday } from '../../db/types'
import { CATALOG } from '../../domain/catalog'
import { addDays, firstWeekday, isoWeekday, toDateKey } from '../../domain/rotation'
import { bestDayForRecipe, fillMyWeek, pantryMatch, suggestForFreeDays, type Reason, type SuggestInput, type Suggestion } from '../../domain/suggest'
import { formatDate, useT, weekdayName, type TextKey } from '../../i18n'
import { DayRow, DayCardBody } from './DayRow'
import { MiniBody, RotationView } from './RotationView'
import { Tray, TrayCardBody, type TrayEntry, type TraySort } from './Tray'
import { applyAction, describeAction, resolveDrop, shuffleTarget, type Action, type Board, type DragData, type DropData } from './drag'
import { buzz, useReducedMotion } from './parts'
import { useWeekData } from './useWeekData'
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
  items: MenuItem[]
}

interface Toast {
  text: string
  undoLabel: string
  announce: boolean
  undo: () => void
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
  const data = useWeekData()
  const { t, lang } = useT()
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
  const [dockH, setDockH] = useState(140)
  const dockRef = useRef<HTMLDivElement>(null)

  const boardRef = useRef<Board | null>(null)
  boardRef.current = data ? { plan: data.plan, slots: data.slots } : null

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

  // First run: the tray starts up. Decided once, so planning a day does not close it.
  const loaded = data !== undefined
  const startsEmpty = !data?.plan.days.some((d) => d.recipeId)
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

  const input: SuggestInput | undefined = useMemo(
    () => data && { recipes: data.recipes, lines: data.lines, inStock: data.inStock, isPerishable: (id) => PERISHABLE.has(id), dayProfiles: data.profiles, plan: data.plan, feedback: data.feedback, lastCooked: data.lastCooked },
    [data],
  )

  const suggestionsOn = data?.settings.suggestionsOn ?? true
  const suggestions = useMemo(() => {
    const map = new Map<Weekday, Suggestion>()
    if (!data || !input || !suggestionsOn || data.recipes.length === 0) return map
    for (const s of suggestForFreeDays(input)) {
      const dismissed = data.feedback.some((f) => f.weekStart === data.plan.weekStart && f.weekday === s.weekday && f.recipeId === s.recipeId && f.outcome === 'dismissed')
      if (!dismissed) map.set(s.weekday, s)
    }
    return map
  }, [data, input, suggestionsOn])

  const topFits = useMemo(() => {
    const set = new Set<string>()
    if (!data || !input || !suggestionsOn) return set
    const free = data.plan.days.filter((d) => !d.recipeId && d.status !== 'skipped').map((d) => d.weekday)
    if (free.length === 0) return set
    const planned = new Set(data.plan.days.filter((d) => d.recipeId).map((d) => d.recipeId!))
    const scored = data.recipes
      .filter((r) => !planned.has(r.id))
      .map((r) => ({ id: r.id, score: bestDayForRecipe(input, r.id, free)?.score ?? -1 }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score)
    for (const x of scored.slice(0, 3)) set.add(x.id)
    return set
  }, [data, input, suggestionsOn])

  const activeRecipeId = drag?.recipeId
  const bestWeekday = useMemo(() => {
    if (!data || !input || !suggestionsOn || !drag) return undefined
    const days = data.plan.days.map((d) => d.weekday).filter((w) => !(drag.kind === 'day' && w === drag.weekday))
    return bestDayForRecipe(input, drag.recipeId, days)?.weekday
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRecipeId, input, drag?.kind])

  if (!data || !input) return <div className="week-wrap" />

  const { plan, slots, recipes, settings } = data
  const first = firstWeekday(data.locale)
  const order = Array.from({ length: 7 }, (_, i) => (((first - 1 + i) % 7) + 1) as Weekday)
  const dateOf = (w: Weekday) => addDays(plan.weekStart, (w - first + 7) % 7)
  const todayKey = toDateKey(data.now)
  const todayWeekday = isoWeekday(data.now)
  const dayName = (w: Weekday) => weekdayName(lang, w)
  const title = (id: string) => recipeMap.get(id)?.title ?? t('shell.recipeGone')
  const board: Board = { plan, slots }
  const dayOf = (w: Weekday) => plan.days.find((d) => d.weekday === w) ?? { weekday: w, status: 'planned' as const }
  const hasPlanned = plan.days.some((d) => d.recipeId)
  const freeDays = plan.days.filter((d) => !d.recipeId && d.status !== 'skipped')
  const open = trayOpen ?? false

  const reasonText = (r: Reason): string => {
    const p = { ...r.params }
    if (typeof p.weekday === 'number') p.weekday = dayName(p.weekday as Weekday)
    if (r.key === 'reason.usesUpShared') p.item = ITEM_NAME.get(String(p.itemId))?.[lang] ?? String(p.itemId)
    if (r.key === 'reason.notCookedLately' && p.days === 0) return t('week.reason.neverCooked')
    return t(`week.${r.key}` as TextKey, p)
  }

  // ---------- persistence, undo ----------
  async function persist(next: Board, prev: Board) {
    await savePlanAndSlots(next.plan !== prev.plan ? next.plan : undefined, next.slots !== prev.slots ? next.slots : undefined)
  }

  function showToast(text: string, undo: () => void, opts: { undoLabel?: string; announce?: boolean } = {}) {
    window.clearTimeout(toastTimer.current)
    setToast({ text, undo, undoLabel: opts.undoLabel ?? t('week.undo'), announce: opts.announce ?? true })
    toastTimer.current = window.setTimeout(() => setToast(null), UNDO_MS)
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
  async function commit(action: Action, opts: { feedback?: Omit<SuggestionFeedback, 'id' | 'weekStart'>[]; announce?: boolean } = {}) {
    const prev = boardRef.current!
    let next = applyAction(prev, action)
    if (action.type === 'rotAdd') next = { ...next, plan: placeNewRotationEntry(next.plan, action.weekday, action.recipeId, toDateKey(data!.now), data!.locale) }
    if (next.plan === prev.plan && next.slots === prev.slots) return
    await persist(next, prev)
    const ids = await addFeedback(opts.feedback ?? [])
    const d = describeAction(action, title, dayName)
    showToast(t(d.key, d.params), () => void undo(prev, ids), { announce: opts.announce })
    const keys: string[] = []
    if (action.type === 'place') keys.push(`day:${action.weekday}`)
    if (action.type === 'swap') keys.push(`day:${action.a}`, `day:${action.b}`)
    if (action.type === 'rotAdd') keys.push(`mini:${action.weekday}:${action.recipeId}`)
    if (action.type === 'rotReorder') keys.push(`mini:${action.weekday}:${action.recipeId}`)
    if (action.type === 'rotMove') keys.push(`mini:${action.to}:${action.recipeId}`)
    flash(keys)
  }

  async function undo(prev: Board, feedbackIds: string[]) {
    window.clearTimeout(toastTimer.current)
    setToast(null)
    await persist(prev, boardRef.current!)
    if (feedbackIds.length) await db.suggestionFeedback.bulkDelete(feedbackIds)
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
    await persist(applyAction(prev, { type: 'place', weekday, recipeId: to }), prev)
  }

  async function accept(weekday: Weekday) {
    const s = suggestions.get(weekday)
    if (!s) return
    buzz(10)
    await commit({ type: 'place', weekday, recipeId: s.recipeId }, { feedback: [{ weekday, recipeId: s.recipeId, outcome: 'accepted' }] })
  }

  async function dismiss(weekday: Weekday) {
    const s = suggestions.get(weekday)
    if (s) await addFeedback([{ weekday, recipeId: s.recipeId, outcome: 'dismissed' }])
  }

  async function fill() {
    const { plan: filled, added } = fillMyWeek(input!)
    if (added.length === 0) return
    buzz(10)
    const prev = boardRef.current!
    await savePlan(filled)
    const ids = await addFeedback(added.map((s) => ({ weekday: s.weekday, recipeId: s.recipeId, outcome: 'accepted' as const })))
    showToast(t(added.length === 1 ? 'week.filled.one' : 'week.filled.other', { count: added.length }), () => void undo(prev, ids), { undoLabel: t('week.undoAll') })
    flash(added.map((s) => `day:${s.weekday}`))
  }

  // ---------- menus (the tap alternative for every drag) ----------
  const openItem = (r: Recipe): MenuItem => ({ key: 'open', label: t('shell.openRecipe'), onSelect: () => setOpenId(r.id) })

  const dayItem = (w: Weekday, onSelect: () => void): MenuItem => ({
    key: String(w),
    weekday: w,
    label: `${dayName(w)}, ${formatDate(lang, dateOf(w), { day: 'numeric', month: 'short' })}`,
    detail: title(dayOf(w).recipeId ?? '') || (dayOf(w).status === 'skipped' ? t('week.skipped') : t('week.menu.free')),
    onSelect,
  })

  function dayMenu(w: Weekday): MenuSpec {
    const d = dayOf(w)
    const r = recipeMap.get(d.recipeId ?? '')!
    const others = order.filter((x) => x !== w)
    const moveTargets = others.filter((x) => !dayOf(x).recipeId)
    const swapTargets = others.filter((x) => dayOf(x).recipeId)
    const items: MenuItem[] = [openItem(r)]
    const swap = (x: Weekday) => () => void run({ type: 'swap', a: w, b: x, recipeId: r.id, toFree: !dayOf(x).recipeId })
    if (moveTargets.length) items.push({ key: 'move', label: t('week.menu.moveTo'), onSelect: () => ({ title: t('week.menu.moveTitle', { recipe: r.title }), items: moveTargets.map((x) => dayItem(x, swap(x))) }) })
    if (swapTargets.length) items.push({ key: 'swap', label: t('week.menu.swapWith'), onSelect: () => ({ title: t('week.menu.swapTitle', { recipe: r.title }), items: swapTargets.map((x) => dayItem(x, swap(x))) }) })
    items.push({ key: 'skip', label: t('week.menu.skip'), onSelect: () => void run({ type: 'skip', weekday: w }) })
    items.push({ key: 'remove', label: t('week.menu.remove'), onSelect: () => void run({ type: 'clear', weekday: w, recipeId: r.id }) })
    return { title: r.title, items }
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

  function onDragStart(e: DragStartEvent) {
    setDrag(e.active.data.current as DragData)
    setToast(null)
    setMissed(false)
    buzz(15)
  }

  function onDragEnd(e: DragEndEvent) {
    const active = e.active.data.current as DragData
    const action = resolveDrop(board, active, dropOf(e))
    setDrag(null)
    setMissed(!action)
    if (action) {
      buzz(25)
      void commit(action, { feedback: replacedFeedback(action), announce: false })
    }
  }

  const targetName = (d: DropData | null) =>
    !d ? '' : d.kind === 'zone' ? t(view === 'week' ? 'week.target.skip' : 'week.target.remove') : dayName(d.weekday)

  const announcements: Announcements = {
    onDragStart: ({ active }) => t('week.ann.pickedUp', { recipe: title((active.data.current as DragData).recipeId) }),
    onDragOver: ({ active, over }) => {
      const name = title((active.data.current as DragData).recipeId)
      return over ? t('week.ann.over', { recipe: name, target: targetName(over.data.current as DropData) }) : t('week.ann.none', { recipe: name })
    },
    onDragEnd: ({ active, over }) => {
      const a = active.data.current as DragData
      const action = resolveDrop(board, a, (over?.data.current as DropData | undefined) ?? null)
      if (!action) return t('week.ann.missed', { recipe: title(a.recipeId) })
      const d = describeAction(action, title, dayName)
      return t(d.key, d.params)
    },
    onDragCancel: ({ active }) => t('week.ann.cancelled', { recipe: title((active.data.current as DragData).recipeId) }),
  }

  // ---------- tray ----------
  const daysOn = (id: string) => slots.filter((s) => s.recipeIds.includes(id)).map((s) => s.weekday).sort((a, b) => ((a - first + 7) % 7) - ((b - first + 7) % 7))
  const trayEntries: TrayEntry[] = [...recipes]
    .map((r) => ({ recipe: r, match: matchOf(r.id), days: daysOn(r.id), best: topFits.has(r.id) }))
    .sort((a, b) => {
      if (sort === 'pantry') {
        const ra = a.match && a.match.total ? a.match.have / a.match.total : -1
        const rb = b.match && b.match.total ? b.match.have / b.match.total : -1
        if (ra !== rb) return rb - ra
      } else if (a.best !== b.best) return a.best ? -1 : 1
      return a.recipe.title.localeCompare(b.recipe.title, lang)
    })

  async function seed() {
    if (import.meta.env.DEV) {
      const { loadSampleData } = await import('../../dev/seed')
      await loadSampleData(data!.now, data!.locale)
    }
  }

  const range = `${formatDate(lang, plan.weekStart, { day: 'numeric', month: 'short' })} – ${formatDate(lang, addDays(plan.weekStart, 6), { day: 'numeric', month: 'short' })}`
  const showNext = isPlanningTime(data.now, plan.weekStart, settings.planningDay, data.locale) && slots.length > 0
  const nextPlan = showNext ? proposeNext(slots, plan) : undefined
  const overlayRecipe = drag ? recipeMap.get(drag.recipeId) : undefined
  const zoneLabel =
    drag && drag.kind !== 'tray'
      ? t(drag.kind === 'day' ? 'week.zone.skip' : 'week.zone.remove', { day: dayName(drag.weekday) })
      : ''
  const dockPad = drag ? 108 : dockH + 8

  return (
    <div className="week-wrap" style={{ ['--dock-h' as string]: `${dockH}px` }}>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{ announcements, screenReaderInstructions: { draggable: t('week.ann.instructions') } }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setDrag(null)
          setMissed(true)
        }}
      >
        <div className="board" style={{ paddingBottom: dockPad }}>
          <header className="board-head">
            <AppHeader title={t('tab.week')} sub={range} />
            <div className="board-tools">
              <div className="seg" role="group" aria-label={t('week.view.label')}>
                {(['week', 'rotation'] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={view === v} className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
                    {t(`week.view.${v}`)}
                  </button>
                ))}
              </div>
              {view === 'week' && suggestionsOn && freeDays.length > 0 && recipes.length > 0 && (
                <button type="button" className="pencil-btn" onClick={() => void fill()}>
                  <WandIcon />
                  {t('week.fill')}
                </button>
              )}
            </div>
          </header>

          {view === 'week' && !hasPlanned && <p className="hint">{t('week.empty')}</p>}

          {view === 'week' ? (
            <div className="days">
              {order.map((w) => {
                const d = dayOf(w)
                const recipe = d.recipeId ? recipeMap.get(d.recipeId) : undefined
                const s = suggestions.get(w)
                const sr = s && recipeMap.get(s.recipeId)
                return (
                  <DayRow
                    key={w}
                    weekday={w}
                    date={dateOf(w)}
                    today={dateOf(w) === todayKey}
                    day={recipe ? d : { ...d, recipeId: undefined }}
                    recipe={recipe}
                    match={recipe ? matchOf(recipe.id) : undefined}
                    ghost={s && sr ? { recipe: sr, reason: reasonText(s.reason) } : undefined}
                    suggestionsOn={suggestionsOn}
                    canShuffle={!!shuffleTarget(slots, w, d.recipeId)}
                    flipping={flip === w}
                    settling={settle.has(`day:${w}`)}
                    star={bestWeekday === w}
                    drag={drag}
                    onShuffle={() => void shuffle(w)}
                    onOpen={() => recipe && setOpenId(recipe.id)}
                    onMenu={() => setMenu(dayMenu(w))}
                    onAccept={() => void accept(w)}
                    onDismiss={() => void dismiss(w)}
                    onUnskip={() => void persist(applyAction(boardRef.current!, { type: 'unskip', weekday: w }), boardRef.current!)}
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
              onOpen={(r) => setOpenId(r.id)}
              onMenu={(r, w) => setMenu(rotMenu(r, w))}
            />
          )}

          {view === 'week' && nextPlan && (
            <section className="next" aria-label={t('week.next.title')}>
              <h2 className="next-title">{t('week.next.title')}</h2>
              <p className="next-hint">{t('week.next.hint')}</p>
              <ul>
                {order.map((w) => {
                  const r = recipeMap.get(nextPlan.days.find((d) => d.weekday === w)?.recipeId ?? '')
                  return r ? (
                    <li key={w}>
                      <Magnet weekday={w} size="sm" />
                      <span>{r.title}</span>
                    </li>
                  ) : null
                })}
              </ul>
            </section>
          )}
        </div>

        <div className="zone-wrap">
          <SkipZone drag={away ? drag : null} view={view} label={zoneLabel} />
        </div>

        <div ref={dockRef} className={['dock', away && 'is-away'].filter(Boolean).join(' ')}>
          <Tray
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
          <div className="dock-cta">
            <button type="button" className="primary-btn" onClick={() => setShopOpen(true)}>
              {t('week.shop')}
            </button>
          </div>
        </div>

        <DragOverlay dropAnimation={reduced || !missed ? null : { duration: 200, easing: 'ease-out' }} zIndex={80}>
          {drag && overlayRecipe ? (
            drag.kind === 'tray' ? (
              <div className="tray-card is-lifted">
                <TrayCardBody entry={{ recipe: overlayRecipe, match: matchOf(overlayRecipe.id), days: daysOn(overlayRecipe.id), best: false }} />
              </div>
            ) : drag.kind === 'day' ? (
              <div className="card is-lifted">
                <DayCardBody recipe={overlayRecipe} match={matchOf(overlayRecipe.id)} />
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
        <div className="toast" role="status" aria-live={toast.announce ? 'polite' : 'off'} style={{ bottom: dockH + 12 }}>
          <span>{toast.text}</span>
          <button type="button" onClick={toast.undo}>
            {toast.undoLabel}
          </button>
        </div>
      )}

      {shopOpen && <ShopThisWeek weekStart={plan.weekStart} onClose={() => setShopOpen(false)} onShowList={onShowList} />}

      {openId && <RecipeViewer recipeId={openId} onClose={() => setOpenId(null)} />}

      {menu && (
        <MenuSheet title={menu.title} onClose={() => setMenu(null)}>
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
