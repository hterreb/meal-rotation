import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { PlannedDay, Recipe, Weekday } from '../../db/types'
import { Magnet } from '../../components/Magnet'
import { DiceIcon, CloseIcon, MenuIcon } from '../../components/icons'
import { useT, weekdayName } from '../../i18n'
import type { DragData } from './drag'
import { RecipeMeta, RecipeThumb } from '../../components/RecipeCard'
import { minutesText } from './parts'

export interface DayRowProps {
  weekday: Weekday
  date: string
  today: boolean
  day: PlannedDay
  recipe?: Recipe
  match?: { have: number; total: number }
  /** A suggestion for a free day, with its one reason already translated. */
  ghost?: { recipe: Recipe; reason: string }
  suggestionsOn: boolean
  canShuffle: boolean
  flipping: boolean
  settling: boolean
  star: boolean
  drag: DragData | null
  onShuffle: () => void
  /** Tap on the card: open the recipe. */
  onOpen: () => void
  onMenu: () => void
  onAccept: () => void
  onDismiss: () => void
  onUnskip: () => void
}

/** One day of This week: magnet plus a card. The whole row is a drop target; a planned card is also draggable. */
export function DayRow(p: DayRowProps) {
  const { t, lang } = useT()
  const skipped = p.day.status === 'skipped'
  const planned = !!p.recipe && !skipped
  const dayName = weekdayName(lang, p.weekday)

  const drop = useDroppable({ id: `day:${p.weekday}`, data: { kind: 'day', weekday: p.weekday } })
  const dragData: DragData = { kind: 'day', weekday: p.weekday, recipeId: p.recipe?.id ?? '' }
  const dr = useDraggable({ id: `daycard:${p.weekday}`, data: dragData, disabled: !planned })

  const valid = !!p.drag && (p.drag.kind === 'tray' || (p.drag.kind === 'day' && p.drag.weekday !== p.weekday))
  const target = valid && drop.isOver
  const rowCls = ['day', valid && 'is-valid', target && 'is-target', p.settling && 'is-settle'].filter(Boolean).join(' ')

  const time = minutesText(t, p.recipe?.totalTime)
  const matchText = p.match && p.match.total > 0 ? t('week.atHome', { have: p.match.have, total: p.match.total }) : undefined
  // A tap (a click without a drag) opens the recipe. dnd-kit swallows the click after a drag, and the buttons inside the card handle their own.
  const openOnTap = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('button')) p.onOpen()
  }

  let card
  if (planned && p.recipe) {
    const aria = [dayName + (p.today ? `, ${t('week.today')}` : ''), p.recipe.title, time, matchText].filter(Boolean).join(', ')
    card = (
      <div
        ref={(n) => {
          dr.setNodeRef(n)
          dr.setActivatorNodeRef(n)
        }}
        {...dr.attributes}
        {...dr.listeners}
        role="group"
        aria-pressed={undefined}
        aria-label={aria}
        className={['card', 'card--draggable', dr.isDragging && 'is-origin', p.flipping && 'is-flip'].filter(Boolean).join(' ')}
        onClick={openOnTap}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DayCardBody recipe={p.recipe} match={p.match} tonight={p.today} />
        <button
          type="button"
          className="icon-btn"
          aria-label={t('week.shuffle', { day: dayName })}
          aria-disabled={!p.canShuffle}
          disabled={!p.canShuffle}
          onClick={p.onShuffle}
        >
          <DiceIcon />
        </button>
        <button type="button" className="icon-btn" aria-label={t('week.menu.open', { recipe: p.recipe.title })} onClick={p.onMenu}>
          <MenuIcon />
        </button>
      </div>
    )
  } else if (skipped) {
    card = (
      <div className="card card--off" aria-label={`${dayName}, ${t('week.skipped')}`} role="group">
        <span className="card-text">
          <span className="card-title card-title--light">{t('week.skipped')}</span>
          <span className="card-meta">{t('week.skippedMeta')}</span>
        </span>
        <button type="button" className="text-btn" onClick={p.onUnskip}>
          {t('week.undo')}
        </button>
      </div>
    )
  } else if (p.ghost && p.suggestionsOn) {
    card = (
      <div className="card card--pencil">
        <button type="button" className="ghost-main" aria-label={t('week.suggest.accept', { recipe: p.ghost.recipe.title, day: dayName })} onClick={p.onAccept}>
          <RecipeThumb recipe={p.ghost.recipe} size={44} />
          <span className="card-text">
            <span className="card-title">{p.ghost.recipe.title}?</span>
            <span className="card-meta">{p.ghost.reason}</span>
          </span>
        </button>
        <button type="button" className="icon-btn" aria-label={t('week.suggest.dismiss', { day: dayName })} onClick={p.onDismiss}>
          <CloseIcon />
        </button>
      </div>
    )
  } else {
    card = (
      <div className="card card--free" role="group" aria-label={`${dayName}, ${t('week.freeDay')}`}>
        <span>{p.suggestionsOn ? `${t('week.freeDay')}. ${t('week.dragHere')}.` : t('week.dragHere')}</span>
      </div>
    )
  }

  return (
    <div ref={drop.setNodeRef} className={rowCls} data-weekday={p.weekday}>
      <Magnet weekday={p.weekday} today={p.today} pull={target} off={skipped} star={p.star && valid} className="day-magnet" />
      {card}
    </div>
  )
}

/** Card content, shared by the row and the lifted copy. */
export function DayCardBody({ recipe, match, tonight }: { recipe: Recipe; match?: { have: number; total: number }; tonight?: boolean }) {
  const { t } = useT()
  return (
    <>
      <RecipeThumb recipe={recipe} size={44} />
      <span className="card-text">
        <span className="card-title">{recipe.title}</span>
        <span className="card-meta">
          <RecipeMeta recipe={recipe} match={match} lead={tonight && <span>{t('week.tonight')}</span>} />
        </span>
      </span>
    </>
  )
}
