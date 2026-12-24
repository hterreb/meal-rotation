import { useEffect, useRef, useState } from 'react'
import { ateOne, clearPast, moveTo, planLeftoverOnDate, restoreLeftover, throwAway, useLeftovers, usePlan, useRecipeTraits, type RecipeTraits } from '../../db/leftovers'
import { updateSettings, useSettings } from '../../db/settings'
import type { Leftover, Place, WeekPlan } from '../../db/types'
import { allowedMoves, canPlanOn, leftoverState, sortEatNext } from '../../domain/leftovers'
import { addDays, isFreeDay, isoWeekday, toDateKey, weekStartFor } from '../../domain/rotation'
import { MenuSheet } from '../../components/MenuSheet'
import { EmptyState } from '../../components/EmptyState'
import { formatDate, useT, weekdayName } from '../../i18n'
import { daysLeftInWeek, stateText } from './helpers'
import { LeftoverDetail } from './LeftoverDetail'
import { LogLeftoverSheet } from './LogLeftoverSheet'
import { PlaceTag, useTr } from './parts'
import './leftovers.css'

const UNDO_MS = 5000
const locale = () => (typeof navigator === 'undefined' ? 'en' : navigator.language)

interface Toast {
  text: string
  undo?: () => void
}

interface RowProps {
  l: Leftover
  today: string
  recipe?: RecipeTraits
  planned: boolean
  onOpen: () => void
  onMove: () => void
  onPlan: () => void
  onThrow: () => void
  onEatToday: () => void
}

function LeftoverRow({ l, today, recipe, planned, onOpen, onMove, onPlan, onThrow, onEatToday }: RowProps) {
  const { t, plural, lang } = useT()
  const tr = useTr()
  const [stillThere, setStillThere] = useState(false)
  const st = stateText(l, today, tr)
  const moves = allowedMoves(l, today, recipe)
  const past = st.state === 'past'
  const last = st.state === 'last'
  const canFreeze = moves.includes('freezer')
  return (
    <li className={past ? 'lo-row is-past' : 'lo-row'}>
      <div className="lo-row-main">
        <button type="button" className="lo-row-title" onClick={onOpen}>{l.title}</button>
        <div className="lo-row-meta">
          <span>{plural('leftovers.portions', l.portionsLeft)}</span>
          <PlaceTag place={l.place} />
          {l.eatBy && <span>{t('leftovers.eatBy', { day: weekdayName(lang, isoWeekday(new Date(`${l.eatBy}T00:00:00`)), 'short') })}</span>}
        </div>
        {st.lines.length > 0 && <p className={st.alert ? 'lo-row-state lo-alert' : 'lo-row-state'}>{st.lines.join(' · ')}</p>}
      </div>

      {last && !stillThere && (
        <div className="lo-ask" role="group" aria-label={t('leftovers.stillThere')}>
          <span>{t('leftovers.stillThere')}</span>
          <button type="button" className="lo-btn" onClick={() => setStillThere(true)}>{t('leftovers.stillThere.yes')}</button>
          <button type="button" className="lo-btn" onClick={onThrow}>{t('leftovers.stillThere.no')}</button>
        </div>
      )}

      <div className="lo-actions">
        {last && stillThere && !planned && (
          <button type="button" className="lo-btn lo-btn--solid" onClick={() => (canFreeze ? void moveTo(l.id, 'freezer', today) : onEatToday())}>
            {t(canFreeze ? 'leftovers.freezeToday' : 'leftovers.eatToday')}
          </button>
        )}
        {!past && <button type="button" className="lo-btn" onClick={() => void ateOne(l.id)}>{t('leftovers.ateOne')}</button>}
        {!past && moves.length > 0 && <button type="button" className="lo-btn" onClick={onMove}>{t('leftovers.move')}</button>}
        {!past && <button type="button" className="lo-btn" onClick={onPlan}>{t('leftovers.plan')}</button>}
        <button type="button" className={past ? 'lo-btn lo-btn--danger lo-btn--solid' : 'lo-btn lo-btn--danger'} onClick={onThrow}>{t('leftovers.throw')}</button>
      </div>
    </li>
  )
}

/** The Leftovers view of the Pantry tab (§7): one list, eat-next order. */
export function LeftoversView({ adding, onAddClose }: { adding: boolean; onAddClose: () => void }) {
  const { t, lang } = useT()
  const settings = useSettings()
  const leftovers = useLeftovers()
  const recipes = useRecipeTraits()
  const today = toDateKey(new Date())
  const weekStart = weekStartFor(new Date(), locale())
  const plan: WeekPlan | undefined = usePlan(weekStart)
  const [openId, setOpenId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ kind: 'move' | 'plan'; l: Leftover } | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const show = (next: Toast) => {
    window.clearTimeout(timer.current)
    setToast(next)
    timer.current = window.setTimeout(() => setToast(null), UNDO_MS)
  }
  const thrown = (l: Leftover) => {
    void throwAway(l.id).then(() => show({
      text: t('leftovers.thrown', { title: l.title }),
      undo: () => {
        window.clearTimeout(timer.current)
        setToast(null)
        void restoreLeftover(l)
      },
    }))
  }

  const sorted = sortEatNext(leftovers ?? [])
  const pastCount = sorted.filter((l) => leftoverState(l, today).state === 'past').length
  const recipeOf = (l: Leftover) => (l.recipeId ? recipes?.find((r) => r.id === l.recipeId) : undefined)
  // only a day still ahead counts: an older day that was never ticked does not hold the leftover
  const planned = (l: Leftover) => !!plan?.days.some((d) => d.leftoverId === l.id && d.status === 'planned' && addDays(weekStart, (d.weekday - isoWeekday(new Date(`${weekStart}T00:00:00`)) + 7) % 7) >= today)

  const planOn = (l: Leftover, date: string) =>
    planLeftoverOnDate(l.id, date, l.portionsLeft, today, locale()).then(() => setMenu(null), () => show({ text: t('leftovers.plan.error') }))

  const dayFree = (date: string) => isFreeDay(plan?.days.find((d) => d.weekday === isoWeekday(new Date(`${date}T00:00:00`))))
  const eatToday = (l: Leftover) => (dayFree(today) ? void planOn(l, today) : setMenu({ kind: 'plan', l }))

  return (
    <div className="lo-view">
      {settings.loaded && !settings.leftoversIntroSeen && (
        <div className="lo-intro" role="note">
          <p>{t('leftovers.intro')} {t('leftovers.disclaimer')}</p>
          <button type="button" className="lo-link" onClick={() => void updateSettings({ leftoversIntroSeen: true })}>{t('leftovers.intro.dismiss')}</button>
        </div>
      )}

      {pastCount > 0 && (
        <div className="lo-bar">
          <button type="button" className="lo-link" onClick={() => void clearPast(today)}>{t('leftovers.clearAll')}</button>
        </div>
      )}

      {leftovers === undefined ? null : sorted.length === 0 ? (
        <EmptyState message={t('leftovers.empty')} />
      ) : (
        <ul className="lo-list">
          {sorted.map((l) => (
            <LeftoverRow
              key={l.id}
              l={l}
              today={today}
              recipe={recipeOf(l)}
              planned={planned(l)}
              onOpen={() => setOpenId(l.id)}
              onMove={() => setMenu({ kind: 'move', l })}
              onPlan={() => setMenu({ kind: 'plan', l })}
              onThrow={() => thrown(l)}
              onEatToday={() => eatToday(l)}
            />
          ))}
        </ul>
      )}

      {toast && (
        <div className="lo-toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={toast.undo}>{t('leftovers.undo')}</button>}
        </div>
      )}

      {adding && <LogLeftoverSheet mode="manual" onClose={onAddClose} />}
      {openId && <LeftoverDetail leftoverId={openId} onClose={() => setOpenId(null)} />}

      {menu?.kind === 'move' && (
        <MenuSheet title={t('leftovers.move.title', { title: menu.l.title })} onClose={() => setMenu(null)}>
          <ul className="menu-list">
            {allowedMoves(menu.l, today, recipeOf(menu.l)).map((pl: Place) => (
              <li key={pl}>
                <button type="button" className="menu-item" onClick={() => void moveTo(menu.l.id, pl, today).then(() => setMenu(null))}>
                  <span className="menu-label">{t(`leftovers.move.${pl}`)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="menu-cancel" onClick={() => setMenu(null)}>{t('leftovers.menu.cancel')}</button>
        </MenuSheet>
      )}

      {menu?.kind === 'plan' && (() => {
        const days = daysLeftInWeek(today, weekStart).filter((d) => canPlanOn(menu.l, d, today))
        const free = days.filter(dayFree)
        return (
          <MenuSheet title={t('leftovers.plan.title', { title: menu.l.title })} onClose={() => setMenu(null)}>
            {free.length === 0 && <p className="lo-note">{t('leftovers.plan.none')}</p>}
            <ul className="menu-list">
              {days.map((d) => {
                const ok = dayFree(d)
                return (
                  <li key={d}>
                    <button type="button" className="menu-item" disabled={!ok} onClick={() => void planOn(menu.l, d)}>
                      <span className="menu-label">{weekdayName(lang, isoWeekday(new Date(`${d}T00:00:00`)), 'long')}, {formatDate(lang, d, { day: 'numeric', month: 'short' })}</span>
                      {!ok && <span className="menu-detail">{t('leftovers.plan.taken')}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="menu-cancel" onClick={() => setMenu(null)}>{t('leftovers.menu.cancel')}</button>
          </MenuSheet>
        )
      })()}
    </div>
  )
}
