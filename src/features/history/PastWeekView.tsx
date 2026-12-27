import { useState } from 'react'
import { setDayOutcome, undoDayOutcome, type DayOutcomeChoice } from '../../db/week'
import type { PlannedDay, Weekday } from '../../db/types'
import { alsoCookedOn, canCorrect, dateOfDay, outcomeOf, type Outcome } from '../../domain/weeks'
import { addDays, hasContent } from '../../domain/rotation'
import { Magnet } from '../../components/Magnet'
import { MenuSheet } from '../../components/MenuSheet'
import { MenuIcon } from '../../components/icons'
import { RecipeThumb } from '../../components/RecipeCard'
import { formatDate, useT } from '../../i18n'
import { LogLeftoverSheet } from '../leftovers'
import { pastDinners, WeekScore } from '../nutrition'
import { choiceOf, weekdaysOf } from './helpers'
import { SomethingElseSheet } from './SomethingElseSheet'
import type { PastWeekViewProps } from './index'

const Tick = ({ hollow }: { hollow?: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill={hollow ? 'none' : 'currentColor'} stroke="currentColor" />
    {!hollow && <path d="M8 12.5l3 3 5-6" stroke="var(--on-ink)" />}
    {hollow && <path d="M8 12.5l3 3 5-6" strokeOpacity=".4" />}
  </svg>
)

/** A past week in the board's layout: flat and read-only, except the outcome of each day while the correction window is open. */
export function PastWeekView(p: PastWeekViewProps) {
  const { t, lang } = useT()
  const { week, todayKey, locale } = p
  const [menu, setMenu] = useState<Weekday | null>(null)
  const [other, setOther] = useState<Weekday | null>(null)
  const [logFor, setLogFor] = useState<Weekday | null>(null)
  const editable = canCorrect(week.weekStart, todayKey)
  const days = new Map(week.plan.days.map((d) => [d.weekday, d]))
  const also = alsoCookedOn(p.batches, week.weekStart)

  if (week.noRecord || week.plan.days.length === 0) return <p className="h-norecord">{t('history.noRecord')}</p>

  const titleOf = (d: PlannedDay) => {
    if (d.leftoverId && !d.recipeId) return p.leftovers.get(d.leftoverId)?.title ?? d.titleAtTheTime ?? t('leftovers.label')
    return (d.recipeId && p.recipes.get(d.recipeId)?.title) || d.titleAtTheTime || ''
  }

  /** Apply a choice, show a toast with Undo that restores the previous outcome, and show any error as a toast. */
  async function change(d: PlannedDay, to: DayOutcomeChoice) {
    const before = choiceOf(d)
    let snapshot
    try {
      snapshot = await setDayOutcome(week.weekStart, d.weekday, to)
    } catch {
      p.onToast(t('history.error'))
      return
    }
    const text = to === 'cooked' ? t('history.toast.cooked') : to === 'notCooked' ? t('history.toast.notCooked') : to === 'planned' ? t('history.toast.planned') : t('history.toast.other', { title: to.other.title })
    p.onToast(text, before && (() => { void undoDayOutcome(week.weekStart, d.weekday, before, snapshot).catch(() => p.onToast(t('history.error'))) }))
  }

  const word = (o: Outcome): string | undefined =>
    o === 'unconfirmed' || o === 'planned' ? t('history.outcome.planned') : o === 'notCooked' ? t('history.outcome.notCooked') : o === 'skipped' ? t('history.outcome.skipped') : undefined

  return (
    <>
      {p.balance && <WeekScore days={pastDinners(week.plan.days)} balance={p.balance} />}
      <ul className="h-week" aria-label={t('history.overview.title')}>
        {weekdaysOf(locale).map((w) => {
          const d = days.get(w)
          const date = dateOfDay(week.weekStart, w, locale)
          const dateText = formatDate(lang, date)
          const batches = also.filter((b) => b.cookedOn === date)
          const o: Outcome = d ? outcomeOf(d, date < todayKey) : 'free'
          const title = d ? titleOf(d) : ''
          const recipe = d?.recipeId ? p.recipes.get(d.recipeId) : undefined
          const live = !!d && hasContent(d) && o !== 'skipped' && o !== 'free'
          const done = o === 'cooked' || o === 'leftovers'
          const label = done ? t(o === 'leftovers' ? 'history.outcome.eaten' : 'history.outcome.cooked') : undefined
          const text = label ?? word(o)
          const instead = d?.status === 'other' ? d.cookedInstead?.title : undefined
          // leftovers can be logged up to 7 days back (leftovers spec §4), and only once per cooked day
          const askLeft = o === 'cooked' && !!recipe && date >= addDays(todayKey, -7) && !p.batches.some((b) => b.weekStart === week.weekStart && b.weekday === w)
          return (
            <li key={w} className="h-day">
              <Magnet weekday={w} size="md" off={o === 'skipped'} />
              <div className={`h-card${done ? ' is-done' : ''}`} role="group" aria-label={[dateText, title, instead && t('history.instead', { title: instead }), text].filter(Boolean).join(', ')}>
                {recipe ? <RecipeThumb recipe={recipe} size={44} /> : title ? <span className="thumb thumb--letter" style={{ width: 44, height: 44, fontSize: 18 }} aria-hidden="true">{title.charAt(0).toUpperCase()}</span> : null}
                <span className="h-text">
                  <span className={`h-title${instead ? ' is-struck' : ''}`}>{title || (o === 'free' ? t('week.freeDay') : '')}</span>
                  {instead && <span className="h-instead">{t('history.instead', { title: instead })}</span>}
                  <span className="h-date">{dateText}</span>
                </span>
                {live && editable ? (
                  <button
                    type="button"
                    className="h-tick"
                    aria-pressed={done}
                    aria-label={`${t('history.outcome.cooked')}, ${title}`}
                    onClick={() => d && void change(d, done ? 'notCooked' : 'cooked')}
                  >
                    <Tick hollow={!done} />
                    {text && !done && <span className="h-word">{text}</span>}
                  </button>
                ) : (
                  <span className="h-outcome">
                    {done && <Tick />}
                    {o === 'unconfirmed' && <Tick hollow />}
                    {text && <span className={done ? 'h-sr' : 'h-word'}>{text}</span>}
                  </span>
                )}
                {live && editable && (
                  <button type="button" className="h-menu" aria-label={t('history.menu.open', { title })} onClick={() => setMenu(w)}>
                    <MenuIcon />
                  </button>
                )}
              </div>
              {askLeft && (
                <button type="button" className="text-btn h-left" aria-label={`${t('leftovers.after.title')} ${title}`} onClick={() => setLogFor(w)}>
                  {t('leftovers.after.title')}
                </button>
              )}
              {batches.map((b) => (
                <p key={b.id} className="h-also">{t('history.alsoCooked', { title: b.title })}</p>
              ))}
            </li>
          )
        })}
      </ul>
      {menu && days.get(menu) && (() => {
        const d = days.get(menu)!
        const title = titleOf(d)
        const close = () => setMenu(null)
        const pick = (to: DayOutcomeChoice) => { close(); void change(d, to) }
        return (
          <MenuSheet title={title} onClose={close}>
            <ul className="menu-list">
              <li><button type="button" className="menu-item" onClick={() => pick('cooked')}><span className="menu-label">{t('history.menu.cooked')}</span></button></li>
              <li><button type="button" className="menu-item" onClick={() => pick('notCooked')}><span className="menu-label">{t('history.menu.notCooked')}</span></button></li>
              <li><button type="button" className="menu-item" onClick={() => { close(); setOther(d.weekday) }}><span className="menu-label">{t('history.menu.other')}</span></button></li>
              {d.recipeId && p.recipes.has(d.recipeId) && (
                <li><button type="button" className="menu-item" onClick={() => { close(); p.onOpenRecipe(d.recipeId!) }}><span className="menu-label">{t('history.menu.openRecipe')}</span></button></li>
              )}
            </ul>
            <button type="button" className="menu-cancel" onClick={close}>{t('history.clear.cancel')}</button>
          </MenuSheet>
        )
      })()}
      {logFor && days.get(logFor)?.recipeId && (() => {
        const d = days.get(logFor)!
        const servings = p.recipes.get(d.recipeId!)?.servings
        return (
          <LogLeftoverSheet
            mode="after"
            recipeId={d.recipeId}
            title={titleOf(d)}
            weekStart={week.weekStart}
            weekday={d.weekday}
            cookedOn={dateOfDay(week.weekStart, d.weekday, locale)}
            initialPortions={d.batchMultiplier && servings ? servings * (d.batchMultiplier - 1) : 0}
            onClose={() => setLogFor(null)}
          />
        )
      })()}
      {other && days.get(other) && (
        <SomethingElseSheet
          plannedTitle={titleOf(days.get(other)!)}
          recipes={[...p.recipes.values()]}
          onClose={() => setOther(null)}
          onSave={(instead) => { const d = days.get(other)!; setOther(null); void change(d, { other: instead }) }}
        />
      )}
    </>
  )
}
