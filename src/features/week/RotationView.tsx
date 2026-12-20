import { useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { DEFAULT_TIME_BUDGETS, type DayProfile, type Recipe, type RotationSlot, type Weekday } from '../../db/types'
import { Magnet } from '../../components/Magnet'
import { MenuIcon } from '../../components/icons'
import type { RotationGap, WeekdayBalance } from '../../domain/balance'
import { nextRecipeId } from '../../domain/rotation'
import { useT, weekdayName } from '../../i18n'
import type { DragData } from './drag'
import { RecipeThumb } from '../../components/RecipeCard'
import { translateOf } from './parts'
import '../nutrition/nutrition.css'

export function MiniBody({ recipe }: { recipe: Recipe }) {
  return (
    <>
      <RecipeThumb recipe={recipe} size={32} />
      <span className="mini-title">{recipe.title}</span>
    </>
  )
}

function Mini({ recipe, weekday, next, settling, onOpen, onMenu }: { recipe: Recipe; weekday: Weekday; next: boolean; settling: boolean; onOpen: () => void; onMenu: () => void }) {
  const { t } = useT()
  const data: DragData = { kind: 'rot', weekday, recipeId: recipe.id }
  const s = useSortable({ id: `rot:${weekday}:${recipe.id}`, data })
  const style = { transform: translateOf(s.transform), transition: s.transition }
  return (
    <div
      ref={(n) => {
        s.setNodeRef(n)
        s.setActivatorNodeRef(n)
      }}
      style={style}
      {...s.attributes}
      {...s.listeners}
      role="group"
      aria-pressed={undefined}
      aria-label={recipe.title + (next ? `, ${t('week.rotation.next')}` : '')}
      className={['mini', next && 'is-next', s.isDragging && 'is-origin', settling && 'is-settle'].filter(Boolean).join(' ')}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('button')) onOpen()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <MiniBody recipe={recipe} />
      <button type="button" className="icon-btn icon-btn--mini" aria-label={t('week.menu.open', { recipe: recipe.title })} onClick={onMenu}>
        <MenuIcon />
      </button>
    </div>
  )
}

interface RowProps {
  weekday: Weekday
  slot?: RotationSlot
  budget?: DayProfile['timeBudget']
  recipes: Map<string, Recipe>
  today: boolean
  star: boolean
  drag: DragData | null
  settle: Set<string>
  /** Split of this weekday's list (nutrition spec §8). Unset when nutrition is off. */
  balance?: WeekdayBalance
  onOpen: (r: Recipe) => void
  onMenu: (r: Recipe, weekday: Weekday) => void
}

function RotationRow({ weekday, slot, budget, recipes, today, star, drag, settle, balance, onOpen, onMenu }: RowProps) {
  const { t, lang } = useT()
  const drop = useDroppable({ id: `rotday:${weekday}`, data: { kind: 'rotDay', weekday } })
  const valid = !!drag && drag.kind !== 'day'
  const target = valid && drop.isOver
  const list = (slot?.recipeIds ?? []).map((id) => recipes.get(id)).filter((r): r is Recipe => !!r)
  const next = slot ? nextRecipeId(slot) : undefined
  const ids = list.map((r) => `rot:${weekday}:${r.id}`)
  const cls = ['rot', valid && 'is-valid', target && 'is-target'].filter(Boolean).join(' ')
  return (
    <div ref={drop.setNodeRef} className={cls} data-weekday={weekday}>
      <Magnet weekday={weekday} today={today} pull={target} star={star && valid} />
      <div className="rot-body">
        <div className="rot-head">
          <span className="rot-name">{weekdayName(lang, weekday)}</span>
          <span className="rot-budget">{t(`week.budget.${budget ?? DEFAULT_TIME_BUDGETS[weekday]}`)}</span>
        </div>
        {balance && list.length > 0 && (
          <>
            <span className="rot-split">{t('nutrition.week.split', balance.split)}</span>
            {balance.allRich && <p className="rot-note">{t('nutrition.rot.allRich')}</p>}
          </>
        )}
        <SortableContext items={ids} strategy={rectSortingStrategy}>
          <div className="rot-cards">
            {list.map((r) => (
              <Mini key={r.id} recipe={r} weekday={weekday} next={r.id === next && list.length > 1} settling={settle.has(`mini:${weekday}:${r.id}`)} onOpen={() => onOpen(r)} onMenu={() => onMenu(r, weekday)} />
            ))}
            {list.length === 0 && <span className="mini mini--free">{t('week.dragHere')}</span>}
          </div>
        </SortableContext>
      </div>
    </div>
  )
}

export interface RotationViewProps {
  order: Weekday[]
  slots: RotationSlot[]
  profiles: DayProfile[]
  recipes: Map<string, Recipe>
  todayWeekday: Weekday
  bestWeekday?: Weekday
  drag: DragData | null
  settle: Set<string>
  /** Per-weekday split and the named gaps. Unset when nutrition is off. */
  balance?: { perWeekday: WeekdayBalance[]; missing: RotationGap[] }
  onOpen: (r: Recipe) => void
  onMenu: (r: Recipe, weekday: Weekday) => void
}

/** Rotation: each weekday's favourites in serving order. Ink outline = next up. */
export function RotationView(p: RotationViewProps) {
  const { t } = useT()
  return (
    <div className="rots">
      {p.balance && p.balance.missing.length > 0 && (
        <ul className="rot-gaps">
          {p.balance.missing.map((g) => <li key={g}>{t(`nutrition.gap.${g}`)}</li>)}
        </ul>
      )}
      {p.order.map((w) => (
        <RotationRow
          key={w}
          weekday={w}
          slot={p.slots.find((s) => s.weekday === w)}
          budget={p.profiles.find((x) => x.weekday === w)?.timeBudget}
          recipes={p.recipes}
          today={w === p.todayWeekday}
          star={p.bestWeekday === w}
          drag={p.drag}
          settle={p.settle}
          balance={p.balance?.perWeekday.find((x) => x.weekday === w)}
          onOpen={p.onOpen}
          onMenu={p.onMenu}
        />
      ))}
    </div>
  )
}
