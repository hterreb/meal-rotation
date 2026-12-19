import { useContext, type ReactNode } from 'react'
import { OpenSettingsContext } from '../../components/AppHeader'
import { ChevronIcon, MenuIcon } from '../../components/icons'
import { SettingsButton } from '../settings'
import { useT } from '../../i18n'

export interface WeekNavProps {
  title: string
  sub?: ReactNode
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
}

/** The Week tab header: title (a button), arrows, week menu, settings gear. The title is a polite live region, so a week change is announced. */
export function WeekNav(p: WeekNavProps) {
  const { t } = useT()
  const openSettings = useContext(OpenSettingsContext)
  return (
    <div className="app-head week-nav">
      <div className="app-head-main" aria-live="polite" aria-atomic="true">
        <h1 className="display">
          <button type="button" className="title-btn" aria-label={t('week.nav.overview', { title: p.title })} onClick={p.onTitle}>
            {p.title}
          </button>
        </h1>
        {p.sub ? <p className="app-head-sub">{p.sub}</p> : null}
      </div>
      <div className="app-head-actions">
        <button type="button" className="icon-btn nav-arrow nav-arrow--prev" aria-label={t('week.nav.prev')} disabled={!p.canPrev} onClick={p.onPrev}>
          <ChevronIcon />
        </button>
        <button type="button" className="icon-btn nav-arrow nav-arrow--next" aria-label={t('week.nav.next')} disabled={!p.canNext} onClick={p.onNext}>
          <ChevronIcon />
        </button>
        {p.onMenu && (
          <button type="button" className="icon-btn" aria-label={t('week.nav.menu')} onClick={p.onMenu}>
            <MenuIcon />
          </button>
        )}
        <SettingsButton onClick={openSettings} />
      </div>
      {p.onToday && (
        <button type="button" className="pencil-btn today-btn" onClick={p.onToday}>
          {t('week.nav.today')}
        </button>
      )}
    </div>
  )
}
