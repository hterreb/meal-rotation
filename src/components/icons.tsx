import type { ReactNode } from 'react'
import type { IconKind } from '../domain/itemIcon'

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
export const CloseIcon = () => svg(<path d="M6 6l12 12M18 6L6 18" />)
export const ChevronIcon = () => svg(<path d="M6 14l6-6 6 6" />)
export const WandIcon = () =>
  svg(
    <>
      <path d="M5 19L15 9" />
      <path d="M15 4v3M13.5 5.5h3M19 10v2M18 11h2" />
    </>,
  )

const AISLE_PATHS: Record<IconKind, ReactNode> = {
  produce: <path d="M5 19C5 10.5 10.5 5 19 5c0 8.5-5.5 14-14 14zM5 19l8-8" />,
  bakery: <path d="M7 20V11.6A3.5 3.5 0 0 1 8.5 5h7A3.5 3.5 0 0 1 17 11.6V20z" />,
  meat_fish: <><ellipse cx="9" cy="9" rx="7" ry="5" transform="rotate(45 9 9)" /><path d="M13.5 13.5l3.5 3.5" /><circle cx="18.7" cy="16.9" r="1.6" /><circle cx="16.9" cy="18.7" r="1.6" /></>,
  fish: <><path d="M20 12c-2.5 3.5-5.5 5-8.5 5S6 15.5 4.5 12C6 8.5 8.5 7 11.5 7s6 1.5 8.5 5zM4.5 12 2 8.5v7z" /><circle cx="16" cy="11" r=".8" fill="currentColor" /></>,
  dairy_eggs: <path d="M7 21V10l3-4h4l3 4v11zM10 6V3.5h4V6M7 10h10" />,
  frozen: <path d="M12 21V3M4.2 16.5l15.6-9M4.2 7.5l15.6 9M12 6.5l-1.8-1.8M12 6.5l1.8-1.8M7.2 9.2l-2.5.7M7.2 9.2l-.6-2.5M7.2 14.8l-.6 2.5M7.2 14.8l-2.5-.7M12 17.5l1.8 1.8M12 17.5l-1.8 1.8M16.8 14.8l2.5-.7M16.8 14.8l.6 2.5M16.8 9.2l.6-2.5M16.8 9.2l2.5.7" />,
  pasta_grains: <path d="M12 21V6.5M12 6.5c-1-1-1-2.5 0-3.5 1 1 1 2.5 0 3.5zM12 10c-1.8 0-3.5-1.5-3.5-3.5 1.8 0 3.5 1.5 3.5 3.5zm0 0c1.8 0 3.5-1.5 3.5-3.5-1.8 0-3.5 1.5-3.5 3.5zM12 14c-1.8 0-3.5-1.5-3.5-3.5 1.8 0 3.5 1.5 3.5 3.5zm0 0c1.8 0 3.5-1.5 3.5-3.5-1.8 0-3.5 1.5-3.5 3.5zM12 18c-1.8 0-3.5-1.5-3.5-3.5 1.8 0 3.5 1.5 3.5 3.5zm0 0c1.8 0 3.5-1.5 3.5-3.5-1.8 0-3.5 1.5-3.5 3.5z" />,
  canned_jars: <><ellipse cx="12" cy="6" rx="6" ry="2.2" /><path d="M6 6v12c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2V6M6 10c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2" /></>,
  baking: <><path d="M6 12c0-3.3 2.7-6 6-6s6 2.7 6 6zM6.5 12l1.5 8h8l1.5-8M10 12l.5 8M14 12l-.5 8" /><circle cx="12" cy="4" r="1" /></>,
  spices: <><path d="M7 20v-8c0-2.2 2.2-4 5-4s5 1.8 5 4v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1zM9 8.4V6a3 3 0 0 1 6 0v2.4" /><circle cx="10.8" cy="5.4" r=".6" fill="currentColor" /><circle cx="13.2" cy="5.4" r=".6" fill="currentColor" /></>,
  oils_condiments: <path d="M10 3h4M10.5 3v4.5L8 10.5V20a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-9.5l-2.5-3V3M8 14h8" />,
  drinks: <path d="M6 4h12l-1.5 16a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1zM6.6 9h10.8" />,
  other: <path d="M5 8h14l-1 12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM9 10V7a3 3 0 0 1 6 0v3" />,
}

/** One-colour line icon for an item's aisle (pantry tiles and rows, pantry check). */
export const AisleIcon = ({ kind }: { kind: IconKind }) => svg(AISLE_PATHS[kind])
