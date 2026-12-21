import type { ReactNode } from 'react'

// Outline icons, 1.75 stroke, round ends (design document, Controls).
const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const DiceIcon = () =>
  svg(
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <circle cx="9" cy="9" r="1" fill="currentColor" />
      <circle cx="15" cy="15" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>,
  )
export const StarIcon = () => svg(<path d="M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.8l5-.7z" />)
export const MenuIcon = () =>
  svg(
    <>
      <circle cx="12" cy="6" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="18" r="1.2" fill="currentColor" />
    </>,
  )
export const TodayIcon = () =>
  svg(
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="3" />
      <path d="M4 10h16M8.5 3.5v3M15.5 3.5v3" />
      <circle cx="12" cy="14.5" r="1.4" fill="currentColor" />
    </>,
  )
export const CloseIcon = () => svg(<path d="M6 6l12 12M18 6L6 18" />)
export const ChevronIcon = () => svg(<path d="M6 14l6-6 6 6" />)
export const WandIcon = () =>
  svg(
    <>
      <path d="M5 19L15 9" />
      <path d="M15 4v3M13.5 5.5h3M19 10v2M18 11h2" />
    </>,
  )
