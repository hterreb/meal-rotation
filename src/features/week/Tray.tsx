import { useDraggable } from '@dnd-kit/core'
import type { Recipe, Weekday } from '../../db/types'
import { Magnet } from '../../components/Magnet'
import { ChevronIcon, MenuIcon, StarIcon } from '../../components/icons'
import { useT, weekdayName } from '../../i18n'
import { RecipeMeta, RecipeThumb } from '../../components/RecipeCard'

export type TraySort = 'fit' | 'pantry'

export interface TrayEntry {
  recipe: Recipe
  match?: { have: number; total: number }
  days: Weekday[]
  best: boolean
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

function TrayCard({ entry, onTap, onPlan }: { entry: TrayEntry; onTap: () => void; onPlan: () => void }) {
  const { t } = useT()
  const dr = useDraggable({ id: `tray:${entry.recipe.id}`, data: { kind: 'tray', recipeId: entry.recipe.id } })
  return (
    <div
      ref={(n) => {
        dr.setNodeRef(n)
        dr.setActivatorNodeRef(n)
      }}
      {...dr.attributes}
      {...dr.listeners}
      role="button"
      aria-pressed={undefined}
      className={['tray-card', dr.isDragging && 'is-origin'].filter(Boolean).join(' ')}
      // A tap (a click without a drag) opens the recipe; the plan button is the tap alternative to dragging.
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('button')) onTap()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <TrayCardBody entry={entry} />
      <button type="button" className="icon-btn icon-btn--mini tray-plan" aria-label={t('week.menu.open', { recipe: entry.recipe.title })} onClick={onPlan}>
        <MenuIcon />
      </button>
    </div>
  )
}

export interface TrayProps {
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
export function Tray({ entries, open, sort, onToggle, onSort, onTap, onPlan, empty }: TrayProps) {
  const { t, plural } = useT()
  return (
    <section className="tray" aria-label={t('week.tray.title')}>
      <div className="tray-head">
        <button type="button" className="tray-toggle" aria-expanded={open} aria-label={open ? t('week.tray.hide') : t('week.tray.show')} onClick={onToggle}>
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
        (entries.length === 0 ? (
          <div className="tray-empty">{empty ?? t('week.tray.empty')}</div>
        ) : (
          <div className="tray-cards">
            {entries.map((e) => (
              <TrayCard key={e.recipe.id} entry={e} onTap={() => onTap(e.recipe)} onPlan={() => onPlan(e.recipe)} />
            ))}
          </div>
        ))}
    </section>
  )
}
