import { useContext, type ReactNode } from 'react'
import { OpenSettingsContext } from '../../components/AppHeader'
import { ChevronIcon, MenuIcon, TodayIcon } from '../../components/icons'
import { SettingsButton } from '../settings'
import { useT } from '../../i18n'

export interface WeekNavProps {
  title: string
  /** The week's dates, for example "4 to 10 Jan": always on the second row. */
  dates: string
  /** Tap on the title opens the weeks overview. */
  onTitle: () => void
  canPrev: boolean
  canNext: boolean
  onPrev: () => void
  onNext: () => void
  /** Set away from the current week: "This week". */
  onToday?: () => void
  /** The week menu (Fix week, Back to rotation, Away…). Unset when the week has none. */
  onMenu?: () => void
  /** The Week / Rotation switch, at the end of the second row. */
  children?: ReactNode
}

/** The Week tab header: title (a button), arrows, week menu, settings gear. The title is a polite live region, so a week change is announced. */
export function WeekNav(p: WeekNavProps) {
  const { t } = useT()
  const openSettings = useContext(OpenSettingsContext)
  return (
    <div className="app-head week-nav">
      <div className="week-nav-title" aria-live="polite" aria-atomic="true">
        <h1 className="display">
          <button type="button" className="title-btn" aria-label={t('week.nav.overviewDates', { title: p.title, dates: p.dates })} onClick={p.onTitle}>
            {p.title}
          </button>
        </h1>
        <span className="week-nav-sr">{p.dates}</span>
      </div>
      <div className="app-head-actions">
        {p.onMenu ? (
          <button type="button" className="icon-btn" aria-label={t('week.nav.menu')} onClick={p.onMenu}>
            <MenuIcon />
          </button>
        ) : (
          <span className="icon-btn week-nav-slot" aria-hidden="true" />
        )}
        <SettingsButton onClick={openSettings} />
      </div>
      <div className="week-nav-sub">
        <div className="week-nav-arrows">
          <button type="button" className="icon-btn nav-arrow nav-arrow--prev" aria-label={t('week.nav.prev')} disabled={!p.canPrev} onClick={p.onPrev}>
            <ChevronIcon />
          </button>
          <button type="button" className="icon-btn nav-arrow nav-arrow--next" aria-label={t('week.nav.next')} disabled={!p.canNext} onClick={p.onNext}>
            <ChevronIcon />
          </button>
        </div>
        <p className="app-head-sub" aria-hidden="true">{p.dates}</p>
        {p.onToday && (
          <button type="button" className="pencil-btn today-btn" aria-label={t('week.nav.today')} onClick={p.onToday}>
            <span className="today-text">{t('week.nav.today')}</span>
            <TodayIcon />
          </button>
        )}
        {p.children}
      </div>
    </div>
  )
}
