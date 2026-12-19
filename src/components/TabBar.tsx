import type { ReactNode } from 'react'
import { useT } from '../i18n'

export type TabId = 'week' | 'recipes' | 'pantry' | 'leftovers' | 'list'

// Icons are taken from the design document's tab bar component.
const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

const TABS: { id: TabId; icon: ReactNode }[] = [
  {
    id: 'week',
    icon: svg(
      <>
        <circle cx="6" cy="7" r="1.9" fill="currentColor" stroke="none" />
        <path d="M11 7h9" />
        <circle cx="6" cy="12" r="1.9" fill="currentColor" stroke="none" />
        <path d="M11 12h9" />
        <circle cx="6" cy="17" r="1.9" fill="currentColor" stroke="none" />
        <path d="M11 17h9" />
      </>,
    ),
  },
  {
    id: 'recipes',
    icon: svg(
      <>
        <rect x="4.5" y="8" width="15" height="12" rx="2.5" />
        <path d="M7.5 4.5h9" />
      </>,
    ),
  },
  {
    id: 'pantry',
    icon: svg(
      <>
        <rect x="8" y="3" width="8" height="3.5" rx="1" />
        <rect x="6" y="6.5" width="12" height="14" rx="3" />
      </>,
    ),
  },
  {
    id: 'leftovers',
    icon: svg(
      <>
        <path d="M4 11h16" />
        <path d="M5 11a7 7 0 0 0 14 0" />
        <path d="M9 5.5c0-1 1-1 1-2" />
        <path d="M14 5.5c0-1 1-1 1-2" />
      </>,
    ),
  },
  {
    id: 'list',
    icon: svg(
      <>
        <path d="M4 7l1.6 1.6L8.5 5.8" />
        <path d="M12 7h8" />
        <path d="M4 13l1.6 1.6 2.9-2.8" />
        <path d="M12 13h8" />
        <path d="M5 19h1.5" />
        <path d="M12 19h8" />
      </>,
    ),
  },
]

export function TabBar({ active, onChange }: { active: TabId; onChange: (id: TabId) => void }) {
  const { t } = useT()
  return (
    <nav className="tabs" aria-label={t('nav.label')}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-current={active === tab.id ? 'page' : undefined}
          className={active === tab.id ? 'tab is-on' : 'tab'}
          onClick={() => onChange(tab.id)}
        >
          {tab.icon}
          <span>{t(`tab.${tab.id}`)}</span>
        </button>
      ))}
    </nav>
  )
}
