import { useEffect, useState, type ReactNode } from 'react'
import { ApiError } from '../../api/client'
import type { TextKey } from '../../i18n'
import type { Lang } from '../../domain/units'

export const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)
export const TickIcon = () => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />)
export const CrossIcon = () => svg(<path d="M6 6l12 12M18 6L6 18" />)

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/** Translation key for an API failure. Anything that is not an ApiError counts as a network problem. */
export function errorKey(e: unknown): TextKey {
  const code = e instanceof ApiError ? e.code : 'network'
  return `list.err.${code}` as TextKey
}

/** Recipe titles for the "For ..." line. */
export function recipeNames(ids: readonly string[], titles: ReadonlyMap<string, string>): string {
  return [...new Set(ids)].map((id) => titles.get(id)).filter(Boolean).join(', ')
}

export type { Lang }
