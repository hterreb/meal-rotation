import { useEffect, useId, useRef, useState } from 'react'
import { copyWeek } from '../../db/week'
import { addDays } from '../../domain/rotation'
import { weekSummary } from '../../domain/weeks'
import type { BoardWeek } from '../../domain/weeks'
import { Magnet } from '../../components/Magnet'
import { MenuSheet } from '../../components/MenuSheet'
import { RecipeThumb } from '../../components/RecipeCard'
import { useSheet } from '../../components/sheetStack'
import { SheetHeader } from '../../components/SheetHeader'
import { useT } from '../../i18n'
import { AwaySheet } from './AwaySheet'
import { summaryLine, weekRange, weekdaysOf } from './helpers'
import type { WeeksOverviewProps } from './index'

/** Full-screen list of weeks, oldest first: past above, the current week marked, upcoming below (feature spec §4). */
export function WeeksOverview(p: WeeksOverviewProps) {
  const { t, lang, plural } = useT()
  const ref = useRef<HTMLDivElement>(null)
  const curRef = useRef<HTMLLIElement>(null)
  useSheet(ref, p.onClose)
  const id = useId()
  const [away, setAway] = useState(false)
  const [reuse, setReuse] = useState<BoardWeek | null>(null)
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null)

  useEffect(() => { curRef.current?.scrollIntoView({ block: 'center' }) }, [])

  const range = (w: { weekStart: string }) => weekRange(lang, w.weekStart, addDays(w.weekStart, 6))
  const upcoming = p.weeks.filter((w) => w.stage === 'upcoming')
  const hasPast = p.weeks.some((w) => w.stage === 'past' && !w.noRecord)

  async function copyTo(from: BoardWeek, to: BoardWeek) {
    setReuse(null)
    try {
      await copyWeek(from.weekStart, to.weekStart)
      setNote({ text: t('history.overview.reused', { dates: range(to) }) })
    } catch {
      setNote({ text: t('history.error'), error: true })
    }
  }

  const summary = (w: BoardWeek) => (w.noRecord || w.plan.days.length === 0 ? (w.stage === 'upcoming' ? t('history.overview.nothing') : t('history.noRecord')) : summaryLine(weekSummary(w.plan, p.todayKey, p.locale), lang) || t('history.overview.nothing'))

  return (
    <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
      <SheetHeader title={t('history.overview.title')} titleId={`${id}-t`} onClose={p.onClose} action={<button type="button" className="btn btn-quiet" onClick={() => setAway(true)}>{t('history.overview.away')}</button>} />
      <div className="sheet-body">
        <p role="status" className={note?.error ? 'h-error' : 'fine'}>{note?.text ?? ''}</p>
        {!hasPast && <p className="fine">{t('history.overview.empty')}</p>}
        <ul className="h-weeks">
          {p.weeks.map((w) => {
            const current = w.weekStart === p.currentWeekStart
            const days = new Map(w.plan.days.map((d) => [d.weekday, d]))
            const canReuse = w.stage === 'past' && !w.noRecord && w.plan.days.some((d) => d.recipeId)
            return (
              <li key={w.weekStart} ref={current ? curRef : undefined} className={`h-wrow${current ? ' is-current' : ''}`}>
                <button type="button" className="h-wmain" aria-current={current ? 'true' : undefined} onClick={() => p.onOpenWeek(w.weekStart)}>
                  <span className="h-wdates">
                    {range(w)}
                    {current && <span className="h-badge">{t('history.overview.current')}</span>}
                  </span>
                  <span className="h-wdays" aria-hidden="true">
                    {weekdaysOf(p.locale).map((wd) => {
                      const d = days.get(wd)
                      const r = d?.recipeId ? p.recipes.get(d.recipeId) : undefined
                      const l = d?.leftoverId ? p.leftovers.get(d.leftoverId) : undefined
                      return (
                        <span key={wd} className="h-wday">
                          <Magnet weekday={wd} size="xs" off={d?.status === 'skipped'} />
                          {d?.status === 'skipped' ? <span className="h-dot is-off" /> : r ? <RecipeThumb recipe={r} size={28} /> : l || d?.recipeId ? <span className="thumb thumb--letter" style={{ width: 28, height: 28, fontSize: 12 }}>{(l?.title ?? d?.titleAtTheTime ?? '?').charAt(0).toUpperCase()}</span> : <span className="h-dot" />}
                        </span>
                      )
                    })}
                  </span>
                  <span className="h-wsum">{summary(w)}</span>
                </button>
                {canReuse && (
                  <button type="button" className="text-btn" aria-label={t('history.overview.reuse.aria', { dates: range(w) })} disabled={upcoming.length === 0} onClick={() => setReuse(w)}>
                    {t('history.overview.reuse')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      {reuse && (
        <MenuSheet title={t('history.overview.reuse.title')} onClose={() => setReuse(null)}>
          <ul className="menu-list">
            {upcoming.map((u) => (
              <li key={u.weekStart}><button type="button" className="menu-item" onClick={() => void copyTo(reuse, u)}><span className="menu-label">{range(u)}</span></button></li>
            ))}
          </ul>
          <button type="button" className="menu-cancel" onClick={() => setReuse(null)}>{t('history.clear.cancel')}</button>
        </MenuSheet>
      )}
      {away && <AwaySheet today={p.todayKey} onClose={() => setAway(false)} onSaved={(n) => setNote({ text: n === 0 ? t('history.away.done.none') : plural('history.away.done', n) })} />}
    </div>
  )
}
