import { useDraggable } from '@dnd-kit/core'
import type { Leftover, Recipe, Weekday } from '../../db/types'
import { Magnet } from '../../components/Magnet'
import { ChevronIcon, MenuIcon, StarIcon } from '../../components/icons'
import { useT, weekdayName } from '../../i18n'
import { RecipeMeta, RecipeThumb } from '../../components/RecipeCard'
import { PlaceTag } from '../leftovers'
import { NutritionCapsule, type CapsuleProps } from '../nutrition'

export type TraySort = 'fit' | 'pantry'

export interface TrayEntry {
  recipe: Recipe
  match?: { have: number; total: number }
  days: Weekday[]
  best: boolean
  capsule?: CapsuleProps
}

export function TrayCardBody({ entry }: { entry: TrayEntry }) {
  const { t, lang } = useT()
  return (
    <>
      <span className="tray-card-top">
        <RecipeThumb recipe={entry.recipe} size={36} />
        <span className="tray-card-title">{entry.recipe.title}</span>
        {entry.best && (
          <span className="pencil-star" title={t('week.tray.bestFit')} role="img" aria-label={t('week.tray.bestFit')}>
            <StarIcon />
          </span>
        )}
      </span>
      <span className="card-meta">
        <RecipeMeta recipe={entry.recipe} match={entry.match} />
      </span>
      {entry.capsule && <NutritionCapsule {...entry.capsule} compact className="card-label" />}
      {entry.days.length > 0 && (
        <span className="tray-days" role="img" aria-label={t('week.tray.onDays', { days: entry.days.map((d) => weekdayName(lang, d)).join(', ') })}>
          {entry.days.map((d) => (
            <Magnet key={d} weekday={d} size="xs" />
          ))}
        </span>
      )}
    </>
  )
}

/** A leftover that can still be planned on a day this week (leftovers spec §7). `eatBy` is the finished line: "Eat by Wed" or "In the freezer". */
export interface LeftoverTrayEntry {
  leftover: Leftover
  recipe?: Recipe
  eatBy: string
  capsule?: CapsuleProps
}

export function LeftoverTrayBody({ entry }: { entry: LeftoverTrayEntry }) {
  const { t, plural } = useT()
  const l = entry.leftover
  return (
    <>
      <span className="tray-card-top">
        {entry.recipe && <RecipeThumb recipe={entry.recipe} size={36} />}
        <span className="tray-card-title">{l.title}</span>
      </span>
      <span className="card-meta">
        <span>{t('leftovers.label')}</span>
        <span>{plural('leftovers.portions', l.portionsLeft)}</span>
        <PlaceTag place={l.place} />
      </span>
      <span className="card-meta">{entry.eatBy}</span>
      {entry.capsule && <NutritionCapsule {...entry.capsule} compact className="card-label" />}
    </>
  )
}

function LeftoverTrayCard({ entry, onTap, onPlan }: { entry: LeftoverTrayEntry; onTap: () => void; onPlan: () => void }) {
  const { t } = useT()
  const dr = useDraggable({ id: `leftover:${entry.leftover.id}`, data: { kind: 'leftover', leftoverId: entry.leftover.id } })
  return (
    <div ref={dr.setNodeRef} className={['tray-card', dr.isDragging && 'is-origin'].filter(Boolean).join(' ')} onContextMenu={(e) => e.preventDefault()}>
      <button type="button" ref={dr.setActivatorNodeRef} {...dr.attributes} {...dr.listeners} role={undefined} className="tray-card-main" onClick={onTap}>
        <LeftoverTrayBody entry={entry} />
      </button>
      <button type="button" className="icon-btn tray-plan" aria-label={t('week.menu.open', { recipe: entry.leftover.title })} onClick={onPlan}>
        <MenuIcon />
      </button>
    </div>
  )
}

function TrayCard({ entry, onTap, onPlan }: { entry: TrayEntry; onTap: () => void; onPlan: () => void }) {
  const { t } = useT()
  const dr = useDraggable({ id: `tray:${entry.recipe.id}`, data: { kind: 'tray', recipeId: entry.recipe.id } })
  return (
    <div ref={dr.setNodeRef} className={['tray-card', dr.isDragging && 'is-origin'].filter(Boolean).join(' ')} onContextMenu={(e) => e.preventDefault()}>
      {/* The primary button is the drag activator (keyboard) and opens the recipe on tap; the plan button is a sibling, not nested. */}
      <button
        type="button"
        ref={dr.setActivatorNodeRef}
        {...dr.attributes}
        {...dr.listeners}
        role={undefined}
        className="tray-card-main"
        onClick={onTap}
      >
        <TrayCardBody entry={entry} />
      </button>
      <button type="button" className="icon-btn tray-plan" aria-label={t('week.menu.open', { recipe: entry.recipe.title })} onClick={onPlan}>
        <MenuIcon />
      </button>
    </div>
  )
}

export interface TrayProps {
  /** Leftovers first, already sorted eat-next. Empty in Rotation view. */
  leftovers?: LeftoverTrayEntry[]
  onTapLeftover?: (l: Leftover) => void
  onPlanLeftover?: (l: Leftover) => void
  entries: TrayEntry[]
  open: boolean
  sort: TraySort
  onToggle: () => void
  onSort: (s: TraySort) => void
  onTap: (r: Recipe) => void
  onPlan: (r: Recipe) => void
  empty?: React.ReactNode
}

/** The favourites tray: every recipe as a compact card. Cards stay here after a drop. */
export function Tray({ entries, open, sort, onToggle, onSort, onTap, onPlan, empty, leftovers = [], onTapLeftover, onPlanLeftover }: TrayProps) {
  const { t, plural } = useT()
  return (
    <section className="tray" aria-label={t('week.tray.title')}>
      <div className="tray-head">
        <button type="button" className="tray-toggle" aria-expanded={open} onClick={onToggle}>
          <span className="tray-title">{t('week.tray.title')}</span>
          <span className="tray-count">{plural('week.tray.count', entries.length)}</span>
          <span className={open ? 'chev is-open' : 'chev'}>
            <ChevronIcon />
          </span>
        </button>
        {open && entries.length > 1 && (
          <div className="seg seg--small" role="group" aria-label={t('week.tray.sort')}>
            {(['fit', 'pantry'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={sort === s} className={sort === s ? 'is-on' : ''} onClick={() => onSort(s)}>
                {s === 'fit' ? t('week.tray.sortFit') : t('week.tray.sortPantry')}
              </button>
            ))}
          </div>
        )}
      </div>
      {open &&
        (entries.length === 0 && leftovers.length === 0 ? (
          <div className="tray-empty">{empty ?? t('week.tray.empty')}</div>
        ) : (
          <div className="tray-cards">
            {leftovers.map((e) => (
              <LeftoverTrayCard key={e.leftover.id} entry={e} onTap={() => onTapLeftover?.(e.leftover)} onPlan={() => onPlanLeftover?.(e.leftover)} />
            ))}
            {entries.map((e) => (
              <TrayCard key={e.recipe.id} entry={e} onTap={() => onTap(e.recipe)} onPlan={() => onPlan(e.recipe)} />
            ))}
          </div>
        ))}
    </section>
  )
}
