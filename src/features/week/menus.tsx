// The action sheets of the Week tab (the tap alternative for every drag): what each menu offers, and the sheet that shows it.
import type { Leftover, PlannedDay, Recipe, Weekday, WeekPlan } from '../../db/types'
import type { DayOutcomeChoice } from '../../db/week'
import { Magnet } from '../../components/Magnet'
import { MenuSheet } from '../../components/MenuSheet'
import { canPlanOn } from '../../domain/leftovers'
import { hasContent } from '../../domain/rotation'
import { dateOfDay, type BoardWeek } from '../../domain/weeks'
import { formatDate, useT, type Language, type TextKey } from '../../i18n'
import { lateLeftover, resolveDrop, type Action, type Board, type DragData, type DropCtx, type DropData } from './drag'
import type { WeekData } from './useWeekData'

/** The three groups of a day menu. */
type Group = 'cook' | 'move' | 'not'
const GROUPS: readonly Group[] = ['cook', 'move', 'not']

export interface MenuItem {
  key: string
  label: string
  detail?: string
  weekday?: Weekday
  group?: Group
  onSelect: () => MenuSpec | void
}
export interface MenuSpec {
  title: string
  /** A plain line under the title (not an action). */
  note?: string
  items: MenuItem[]
}

export interface MenuContext {
  data: WeekData
  viewed: BoardWeek
  plan: WeekPlan
  view: 'week' | 'rotation'
  upcoming: boolean
  order: Weekday[]
  todayKey: string
  t: (key: TextKey, params?: Record<string, string | number>) => string
  lang: Language
  recipeMap: ReadonlyMap<string, Recipe>
  leftoverById: ReadonlyMap<string, Leftover>
  dropCtx: DropCtx
  dayOf: (w: Weekday) => PlannedDay
  dateOf: (w: Weekday) => string
  dayName: (w: Weekday) => string
  title: (recipeId: string) => string
  leftoverTitle: (leftoverId: string) => string
  weekName: (weekStart: string) => string
  /** The recipe "Show another recipe" would put on the day; undefined = there is none. */
  anotherFor: (w: Weekday) => string | undefined
  openRecipe: (recipeId: string) => void
  openLeftover: (leftoverId: string) => void
  portions: (w: Weekday) => void
  shuffle: (w: Weekday) => void
  batch: (w: Weekday, to: 2 | 3 | undefined) => void
  logLeftover: (w: Weekday) => void
  drop: (active: DragData, over: DropData) => void
  run: (action: Action) => void
  unskip: (w: Weekday) => void
  fixOne: (w: Weekday, release: boolean) => void
  fixAll: (release: boolean) => void
  somethingElse: (w: Weekday) => void
  setOutcome: (w: Weekday, to: DayOutcomeChoice, name: string) => void
  backToPlanned: (w: Weekday, name: string) => void
  moveAcross: (from: { weekStart: string; weekday: Weekday }, to: { weekStart: string; weekday: Weekday }, name: string) => void
  away: (from: string) => void
}

export function menus(c: MenuContext) {
  const { data, plan, t, lang, order, todayKey } = c
  const stage = c.viewed.stage
  const slots = data.slots
  const board: Board = { plan, slots }

  const openItem = (r: Recipe): MenuItem => ({ key: 'open', label: t('shell.openRecipe'), group: 'cook', onSelect: () => c.openRecipe(r.id) })

  const dayDetail = (w: Weekday) => {
    const d = c.dayOf(w)
    if (d.leftoverId) return c.leftoverTitle(d.leftoverId)
    if (d.recipeId) return c.title(d.recipeId)
    return d.status === 'skipped' ? t('week.skipped') : t('week.menu.free')
  }

  const dayLabel = (w: Weekday, date: string) => `${c.dayName(w)}, ${formatDate(lang, date, { day: 'numeric', month: 'short' })}`

  const dayItem = (w: Weekday, onSelect: () => void): MenuItem => ({ key: String(w), weekday: w, label: dayLabel(w, c.dateOf(w)), detail: dayDetail(w), onSelect })

  function weekMenu(): MenuSpec {
    const items: MenuItem[] = []
    if (stage === 'upcoming') {
      if (plan.days.some((d) => d.origin === 'forecast' && hasContent(d))) items.push({ key: 'fix', label: t('week.menu.fixWeek'), onSelect: () => c.fixAll(false) })
      if (c.viewed.stored?.days.length) items.push({ key: 'release', label: t('week.menu.release'), onSelect: () => c.fixAll(true) })
    }
    items.push({ key: 'away', label: t('week.menu.away'), onSelect: () => c.away(stage === 'current' ? todayKey : plan.weekStart) })
    return { title: c.weekName(plan.weekStart), items }
  }

  function amountItem(w: Weekday, r: Recipe, mult: 2 | 3 | undefined): MenuItem {
    const amounts = [undefined, 2, 3] as const
    const word = (m: 2 | 3 | undefined) => t(`week.amount.${m ?? 1}` as TextKey)
    return {
      key: 'amount',
      group: 'cook',
      label: t('week.menu.amount', { amount: word(mult).toLowerCase() }),
      onSelect: () => ({
        title: t('week.menu.amountTitle', { recipe: r.title }),
        items: amounts.map<MenuItem>((m) => ({
          key: String(m ?? 1),
          label: word(m),
          detail: m === mult ? t('week.menu.current') : undefined,
          onSelect: () => (m === mult ? undefined : c.batch(w, m)),
        })),
      }),
    }
  }

  function moveWeekItem(w: Weekday, name: string): MenuItem | undefined {
    const weeks = data.weeks.filter((x) => x.stage !== 'past' && x.weekStart !== plan.weekStart)
    if (!weeks.length) return undefined
    return {
      key: 'moveWeek',
      group: 'move',
      label: t('week.menu.moveWeek'),
      onSelect: () => ({
        title: t('week.menu.moveWeekTitle', { recipe: name }),
        items: weeks.map<MenuItem>((x) => ({
          key: x.weekStart,
          label: c.weekName(x.weekStart),
          onSelect: () => ({
            title: t('week.menu.moveWeekDayTitle', { recipe: name, week: c.weekName(x.weekStart) }),
            items: order.map<MenuItem>((y) => {
              const there = x.plan.days.find((e) => e.weekday === y)
              const what = there?.leftoverId ? c.leftoverTitle(there.leftoverId) : there?.recipeId ? c.title(there.recipeId) : t('week.menu.free')
              return {
                key: String(y),
                weekday: y,
                label: dayLabel(y, dateOfDay(x.weekStart, y, data.locale)),
                detail: what,
                onSelect: () => c.moveAcross({ weekStart: plan.weekStart, weekday: w }, { weekStart: x.weekStart, weekday: y }, name),
              }
            }),
          }),
        })),
      }),
    }
  }

  /** Cook, Move, Not this day: only what applies to the day is listed. */
  function dayMenu(w: Weekday): MenuSpec {
    const d = c.dayOf(w)
    const lo = d.leftoverId ? c.leftoverById.get(d.leftoverId) : undefined
    const r = c.recipeMap.get(d.recipeId ?? '')
    const name = lo?.title ?? r?.title ?? c.dayName(w)
    const past = c.dateOf(w) < todayKey
    const skipped = d.status === 'skipped'
    const planned = d.status === 'planned'
    /** Eaten, something else or not cooked: what happened stays on its day. */
    const done = d.status === 'cooked' || d.status === 'other' || d.status === 'notCooked'
    const items: MenuItem[] = []
    const add = (group: Group, key: string, label: string, onSelect: MenuItem['onSelect']) => items.push({ key, group, label, onSelect })

    if (lo) add('cook', 'open', t('week.menu.openLeftover'), () => c.openLeftover(lo.id))
    else if (r) items.push(openItem(r))
    if (lo && planned && lo.portionsLeft > 1) add('cook', 'portions', t('week.menu.portions'), () => c.portions(w))
    if (skipped) add('cook', 'unskip', t('week.menu.unskip'), () => c.unskip(w))
    if (r && !lo && planned) {
      if (c.anotherFor(w)) add('cook', 'another', t('week.menu.another'), () => c.shuffle(w))
      items.push(amountItem(w, r, d.batchMultiplier))
    }
    // A day that is over counts as cooked: it can be corrected here.
    if (r && !lo && past && stage === 'current') {
      const logged = data.batches.some((b) => b.weekStart === plan.weekStart && b.weekday === w && b.recipeId === r.id)
      if ((planned || d.status === 'cooked') && !logged) add('cook', 'log', t('week.menu.leftOver'), () => c.logLeftover(w))
      if (d.status === 'notCooked') add('cook', 'cooked', t('week.menu.wasCooked'), () => c.setOutcome(w, 'cooked', name))
      else if (planned || d.status === 'cooked') add('not', 'notCooked', t('week.menu.notCooked'), () => c.setOutcome(w, 'notCooked', name))
    }

    if (!done && !skipped) {
      const active: DragData = { kind: 'day', weekday: w, recipeId: r?.id ?? '', ...(lo && { leftoverId: lo.id }) }
      // A day that would take the drop, or would say why not ("Too late for this one").
      const targets = order.filter((x) => {
        const over: DropData = { kind: 'day', weekday: x }
        return x !== w && (resolveDrop(board, active, over, c.dropCtx) !== null || !!lateLeftover(board, active, over, c.dropCtx))
      })
      if (targets.length) add('move', 'move', t('week.menu.move'), () => ({ title: t('week.menu.moveTitle', { recipe: name }), items: targets.map((x) => dayItem(x, () => c.drop(active, { kind: 'day', weekday: x }))) }))
      const moveWeek = moveWeekItem(w, name)
      if (moveWeek) items.push(moveWeek)
    }
    if (c.upcoming && !done && !skipped && hasContent(d) && d.origin === 'forecast') add('move', 'fix', t('week.menu.fixDay'), () => c.fixOne(w, false))
    if (c.upcoming && d.origin === 'fixed') add('move', 'release', t('week.menu.release'), () => c.fixOne(w, true))

    if (d.status === 'other' || (stage === 'current' && r && !lo && (planned || d.status === 'notCooked' || (past && d.status === 'cooked')) && c.dateOf(w) <= todayKey)) {
      add('not', 'else', t('week.menu.somethingElse'), () => c.somethingElse(w))
    }
    if (d.status === 'other') add('not', 'planned', t('week.menu.backToPlanned'), () => c.backToPlanned(w, name))
    if (planned) add('not', 'skip', t('week.menu.skip'), () => c.run({ type: 'skip', weekday: w }))
    if (!done && stage !== 'past' && !past) add('not', 'away', t('week.menu.away'), () => c.away(c.dateOf(w)))
    // ponytail: Take off the plan is the pure `clear` action, so Undo restores the board like every other change. It gives the same result as unplanLeftover (db/leftovers.ts).
    if (planned || skipped) add('not', 'remove', t('week.menu.remove'), () => c.run({ type: 'clear', weekday: w, recipeId: r?.id ?? '', ...(lo && { leftoverId: lo.id }) }))
    return { title: name, items, note: d.balanced ? t('week.balanced.note') : undefined }
  }

  function leftoverTrayMenu(l: Leftover): MenuSpec {
    const days = order.filter((w) => canPlanOn(l, c.dateOf(w), todayKey))
    return {
      title: t('week.menu.planTitle', { recipe: l.title }),
      items: [
        { key: 'open', label: t('week.menu.openLeftover'), onSelect: () => c.openLeftover(l.id) },
        ...days.map((w) => dayItem(w, () => c.drop({ kind: 'leftover', leftoverId: l.id }, { kind: 'day', weekday: w }))),
      ],
    }
  }

  const open = (r: Recipe): MenuItem => ({ ...openItem(r), group: undefined })
  const idsOn = (w: Weekday) => slots.find((s) => s.weekday === w)?.recipeIds ?? []

  function trayMenu(r: Recipe): MenuSpec {
    if (c.view === 'week') {
      return { title: t('week.menu.planTitle', { recipe: r.title }), items: [open(r), ...order.map((w) => dayItem(w, () => c.run({ type: 'place', weekday: w, recipeId: r.id })))] }
    }
    const items = order
      .filter((w) => !idsOn(w).includes(r.id))
      .map<MenuItem>((w) => ({ key: String(w), weekday: w, label: c.dayName(w), onSelect: () => c.run({ type: 'rotAdd', weekday: w, recipeId: r.id }) }))
    return { title: t('week.menu.addTitle', { recipe: r.title }), items: [open(r), ...items] }
  }

  /** "Add one" of the rotation hint: every recipe the weekday does not hold yet. */
  function addMenu(w: Weekday): MenuSpec {
    const items = data.recipes
      .filter((r) => !idsOn(w).includes(r.id))
      .sort((a, b) => a.title.localeCompare(b.title, lang))
      .map<MenuItem>((r) => ({ key: r.id, label: r.title, onSelect: () => c.run({ type: 'rotAdd', weekday: w, recipeId: r.id }) }))
    return { title: t('week.menu.addOneTitle', { day: c.dayName(w) }), items }
  }

  function rotMenu(r: Recipe, w: Weekday): MenuSpec {
    const targets = order.filter((x) => x !== w && !idsOn(x).includes(r.id))
    const ids = idsOn(w)
    const at = ids.indexOf(r.id)
    const reorder = (to: number) => () => c.run({ type: 'rotReorder', weekday: w, recipeId: r.id, from: at, to })
    const moves: MenuItem[] = []
    if (at > 0) moves.push({ key: 'up', label: t('week.menu.moveUp'), onSelect: reorder(at - 1) })
    if (at >= 0 && at < ids.length - 1) moves.push({ key: 'down', label: t('week.menu.moveDown'), onSelect: reorder(at + 1) })
    return {
      title: r.title,
      items: [
        open(r),
        ...moves,
        {
          key: 'move',
          label: t('week.menu.moveToWeekday'),
          onSelect: () => ({
            title: t('week.menu.moveTitle', { recipe: r.title }),
            items: targets.map<MenuItem>((x) => ({ key: String(x), weekday: x, label: c.dayName(x), onSelect: () => c.run({ type: 'rotMove', from: w, to: x, recipeId: r.id }) })),
          }),
        },
        { key: 'remove', label: t('week.menu.rotRemove'), onSelect: () => c.run({ type: 'rotRemove', weekday: w, recipeId: r.id }) },
      ],
    }
  }

  return { weekMenu, dayMenu, leftoverTrayMenu, trayMenu, addMenu, rotMenu }
}

/** The action sheet. A day menu has headings for its groups; other menus are one list. */
export function BoardMenu({ menu, setMenu }: { menu: MenuSpec; setMenu: (m: MenuSpec | null) => void }) {
  const { t } = useT()
  const list = (items: MenuItem[], labelledBy?: string) => (
    <ul className="menu-list" aria-labelledby={labelledBy}>
      {items.map((it) => (
        <li key={it.key}>
          <button type="button" className="menu-item" onClick={() => setMenu(it.onSelect() ?? null)}>
            {it.weekday && <Magnet weekday={it.weekday} size="sm" />}
            <span className="menu-label">{it.label}</span>
            {it.detail && <span className="menu-detail">{it.detail}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
  const grouped = GROUPS.map((g) => ({ g, items: menu.items.filter((it) => it.group === g) })).filter((x) => x.items.length)
  return (
    <MenuSheet title={menu.title} onClose={() => setMenu(null)}>
      {menu.note && <p className="menu-note">{menu.note}</p>}
      {grouped.length
        ? grouped.map(({ g, items }) => (
            <div key={g}>
              <h3 className="menu-group" id={`menu-group-${g}`}>{t(`week.menu.group.${g}`)}</h3>
              {list(items, `menu-group-${g}`)}
            </div>
          ))
        : list(menu.items)}
      <button type="button" className="menu-cancel" onClick={() => setMenu(null)}>
        {t('week.menu.cancel')}
      </button>
    </MenuSheet>
  )
}
