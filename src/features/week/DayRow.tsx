import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { Leftover, PlannedDay, Recipe, Weekday } from '../../db/types'
import { Magnet } from '../../components/Magnet'
import { DiceIcon, CloseIcon, MenuIcon } from '../../components/icons'
import { useT, weekdayName } from '../../i18n'
import type { DragData } from './drag'
import { RecipeMeta, RecipeThumb } from '../../components/RecipeCard'
import { PlaceTag } from '../leftovers'
import { NutritionCapsule, type CapsuleProps } from '../nutrition'
import { CheckIcon, minutesText } from './parts'

export interface DayRowProps {
  weekday: Weekday
  date: string
  today: boolean
  /** The day is over: a free one is an empty row. */
  past: boolean
  day: PlannedDay
  recipe?: Recipe
  match?: { have: number; total: number }
  /** The leftover on a leftover day (a day with a leftoverId). */
  leftover?: Leftover
  /** A suggestion for a free day, with its one reason already translated. A leftover suggestion has no title of its own: the reason is the sentence. */
  ghost?: { recipe?: Recipe; title: string; reason: string; leftover?: boolean }
  /** "Swap in leftover X? Last day." as a pencil line under this day's recipe card. */
  swapLine?: { title: string; reason: string }
  /** The label of the day's recipe (a leftover day: its recipe's). Unset when nutrition is off or there is no label. */
  capsule?: CapsuleProps
  /** A nutrition swap proposal for this day: "Swap Friday's pizza for fish tacos? Week 6.3 to 7.2." with its accept label. */
  balanceSwap?: { text: string; acceptLabel: string; dismissLabel: string }
  onBalanceAccept?: () => void
  onBalanceDismiss?: () => void
  /** True when the dragged card may land on this day (the drag table, resolveDrop). */
  validDrop: boolean
  /** The day is today or earlier, so the Cooked / Eaten tick shows. */
  canTick: boolean
  /** A frozen leftover planned on tomorrow: "Move to the fridge". */
  thaw: boolean
  suggestionsOn: boolean
  canShuffle: boolean
  flipping: boolean
  settling: boolean
  star: boolean
  drag: DragData | null
  /** The drag started on a card of this week (a lifted card shows its hollow origin here only). */
  originHere?: boolean
  /** Upcoming weeks: a forecast day is pencilled in; a fixed day is an ordinary card. Unset in the current week. */
  origin?: 'forecast' | 'fixed'
  /** Status 'other': what was cooked instead. */
  instead?: string
  onShuffle: () => void
  /** Tap on the card: open the recipe. */
  onOpen: () => void
  onMenu: () => void
  onAccept: () => void
  onDismiss: () => void
  onUnskip: () => void
  onTick: () => void
  onThaw: () => void
  onSwapAccept: () => void
  onSwapDismiss: () => void
}

/** One day of This week: magnet plus a card. The whole row is a drop target; a planned card is also draggable. */
export function DayRow(p: DayRowProps) {
  const { t, lang, plural } = useT()
  const skipped = p.day.status === 'skipped'
  const cooked = p.day.status === 'cooked'
  const other = p.day.status === 'other'
  const done = cooked || other
  const forecast = p.origin === 'forecast'
  const isLeftover = !!p.leftover && !p.recipe
  const planned = (!!p.recipe || isLeftover) && !skipped
  const dayName = weekdayName(lang, p.weekday)

  const drop = useDroppable({ id: `day:${p.weekday}`, data: { kind: 'day', weekday: p.weekday } })
  const dragData: DragData = { kind: 'day', weekday: p.weekday, recipeId: p.recipe?.id ?? '', ...(isLeftover && { leftoverId: p.leftover!.id }) }
  const dr = useDraggable({ id: `daycard:${p.weekday}`, data: dragData, disabled: !planned || done })
  const lifted = dr.isDragging && p.originHere !== false

  const valid = !!p.drag && p.validDrop
  const target = valid && drop.isOver
  const rowCls = ['day', valid && 'is-valid', target && 'is-target', p.settling && 'is-settle'].filter(Boolean).join(' ')

  const time = minutesText(t, p.recipe?.totalTime)
  const matchText = p.match && p.match.total > 0 ? t('week.atHome', { have: p.match.have, total: p.match.total }) : undefined
  // A tap (a click without a drag) opens the recipe. dnd-kit swallows the click after a drag, and the buttons inside the card handle their own.
  const openOnTap = (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest('button')) p.onOpen()
  }

  const tick = (title: string) => (
    <button
      type="button"
      className="icon-btn icon-btn--tick"
      aria-pressed={cooked}
      aria-label={`${t(isLeftover ? 'week.done.eaten' : 'week.done.cooked')}, ${title}`}
      title={t(isLeftover ? 'week.done.eaten' : 'week.done.cooked')}
      onClick={p.onTick}
    >
      <CheckIcon />
    </button>
  )
  const cardRef = (n: HTMLDivElement | null) => {
    dr.setNodeRef(n)
    dr.setActivatorNodeRef(n)
  }
  const cardCls = ['card', 'card--draggable', done && 'card--done', forecast && 'card--forecast', lifted && 'is-origin', p.flipping && 'is-flip'].filter(Boolean).join(' ')

  let card
  if (planned && p.recipe) {
    const mult = p.day.batchMultiplier
    const aria = [dayName + (p.today ? `, ${t('week.today')}` : ''), p.recipe.title, mult && t('week.batch.aria', { n: mult }), time, matchText, forecast && t('week.forecast.note'), cooked && t('week.done.cooked'), p.instead && t('week.instead', { title: p.instead })].filter(Boolean).join(', ')
    card = (
      <div
        ref={cardRef}
        {...dr.attributes}
        {...dr.listeners}
        role="group"
        aria-pressed={undefined}
        aria-label={aria}
        className={cardCls}
        onClick={openOnTap}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DayCardBody recipe={p.recipe} match={p.match} capsule={p.capsule} tonight={p.today} multiplier={mult} note={p.instead ? t('week.instead', { title: p.instead }) : undefined} />
        {p.canTick && !other && tick(p.recipe.title)}
        {!done && (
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
        )}
        <button type="button" className="icon-btn" aria-label={t('week.menu.open', { recipe: p.recipe.title })} onClick={p.onMenu}>
          <MenuIcon />
        </button>
      </div>
    )
  } else if (planned && p.leftover) {
    const l = p.leftover
    const n = p.day.portionsPlanned ?? l.portionsLeft
    const aria = [dayName + (p.today ? `, ${t('week.today')}` : ''), l.title, t('leftovers.label'), plural('leftovers.portions', n), t(`leftovers.place.${l.place}`), done && t('week.done.eaten')].filter(Boolean).join(', ')
    card = (
      <div
        ref={cardRef}
        {...dr.attributes}
        {...dr.listeners}
        role="group"
        aria-pressed={undefined}
        aria-label={aria}
        className={cardCls}
        onClick={openOnTap}
        onContextMenu={(e) => e.preventDefault()}
      >
        <LeftoverCardBody leftover={l} recipe={p.recipe} portions={n} capsule={p.capsule} />
        {p.canTick && tick(l.title)}
        <button type="button" className="icon-btn" aria-label={t('week.menu.open', { recipe: l.title })} onClick={p.onMenu}>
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
        <button
          type="button"
          className="ghost-main"
          aria-label={p.ghost.leftover ? t('week.suggest.acceptLeftover', { title: p.ghost.title, day: dayName }) : t('week.suggest.accept', { recipe: p.ghost.title, day: dayName })}
          onClick={p.onAccept}
        >
          {p.ghost.recipe ? <RecipeThumb recipe={p.ghost.recipe} size={44} /> : <LetterThumb title={p.ghost.title} />}
          <span className="card-text">
            <span className="card-title">{p.ghost.leftover ? p.ghost.reason : `${p.ghost.title}?`}</span>
            <span className="card-meta">{p.ghost.leftover ? t('leftovers.label') : p.ghost.reason}</span>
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
        {!p.past && <span>{p.suggestionsOn ? `${t('week.freeDay')}. ${t('week.dragHere')}.` : t('week.dragHere')}</span>}
      </div>
    )
  }

  return (
    <div ref={drop.setNodeRef} className={rowCls} data-weekday={p.weekday}>
      <Magnet weekday={p.weekday} today={p.today} pull={target} off={skipped} star={p.star && valid} className="day-magnet" />
      {card}
      {p.swapLine && planned && !done && (
        <div className="swap-line">
          <button type="button" className="ghost-main" aria-label={t('week.suggest.swapAccept', { title: p.swapLine.title, day: dayName })} onClick={p.onSwapAccept}>
            {p.swapLine.reason}
          </button>
          <button type="button" className="icon-btn" aria-label={t('week.suggest.dismiss', { day: dayName })} onClick={p.onSwapDismiss}>
            <CloseIcon />
          </button>
        </div>
      )}
      {p.balanceSwap && planned && !done && (
        <div className="swap-line">
          <button type="button" className="ghost-main" aria-label={p.balanceSwap.acceptLabel} onClick={p.onBalanceAccept}>
            {p.balanceSwap.text}
          </button>
          <button type="button" className="icon-btn" aria-label={p.balanceSwap.dismissLabel} onClick={p.onBalanceDismiss}>
            <CloseIcon />
          </button>
        </div>
      )}
      {p.thaw && planned && !done && (
        <button type="button" className="text-btn thaw-btn" onClick={p.onThaw}>
          {t('week.thaw')}
        </button>
      )}
    </div>
  )
}

/** Card content, shared by the row and the lifted copy. */
export function DayCardBody({ recipe, match, capsule, tonight, multiplier, note }: { recipe: Recipe; match?: { have: number; total: number }; capsule?: CapsuleProps; tonight?: boolean; multiplier?: 2 | 3; note?: string }) {
  const { t } = useT()
  return (
    <>
      <RecipeThumb recipe={recipe} size={44} />
      <span className="card-text">
        <span className="card-title">{recipe.title}</span>
        <span className="card-meta">
          <RecipeMeta recipe={recipe} match={match} lead={
              <>
                {tonight && <span>{t('week.tonight')}</span>}
                {multiplier && <span>×{multiplier}</span>}
              </>
            }
          />
        </span>
        {capsule && <NutritionCapsule {...capsule} compact className="card-label" />}
        {note && <span className="card-note">{note}</span>}
      </span>
    </>
  )
}

function LetterThumb({ title }: { title: string }) {
  return (
    <span className="thumb thumb--letter" style={{ width: 44, height: 44, fontSize: 44 * 0.42 }} aria-hidden="true">
      {title.trim().charAt(0).toUpperCase()}
    </span>
  )
}

/** A leftover card: the recipe title with a Leftovers label, the portions and the place, where a cooked dinner shows time and pantry match (leftovers spec §8). */
export function LeftoverCardBody({ leftover, recipe, portions, capsule }: { leftover: Leftover; recipe?: Recipe; portions: number; capsule?: CapsuleProps }) {
  const { t, plural } = useT()
  return (
    <>
      {recipe ? <RecipeThumb recipe={recipe} size={44} /> : <LetterThumb title={leftover.title} />}
      <span className="card-text">
        <span className="card-title">{leftover.title}</span>
        <span className="card-meta">
          <span>{t('leftovers.label')}</span>
          <span>{plural('leftovers.portions', portions)}</span>
          <PlaceTag place={leftover.place} />
        </span>
        {capsule && <NutritionCapsule {...capsule} compact className="card-label" />}
      </span>
    </>
  )
}
