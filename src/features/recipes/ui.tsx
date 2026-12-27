import { useEffect, useRef, type ReactNode } from 'react'
import type { Weekday } from '../../db/types'
import { useT } from '../../i18n'
import { ApiError } from '../../api/client'
import { ImageDecodeError } from './images'
import { useSheet } from '../../components/sheetStack'
import { SheetHeader } from '../../components/SheetHeader'

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const icons = {
  plus: svg(<path d="M12 5v14M5 12h14" />),
  minus: svg(<path d="M5 12h14" />),
  link: svg(<><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>),
  camera: svg(<><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>),
  pencil: svg(<><path d="M5 19l1-4 9-9 3 3-9 9z" /><path d="M14 7l3 3" /></>),
  trash: svg(<><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></>),
  send: svg(<><path d="M4 12l16-8-6 16-2.5-6.5z" /></>),
  close: svg(<path d="M6 6l12 12M18 6L6 18" />),
  search: svg(<><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>),
}

export const WEEKDAY_COLOR: Record<Weekday, string> = {
  1: 'var(--tomato)', 2: 'var(--carrot)', 3: 'var(--corn)', 4: 'var(--basil)', 5: 'var(--blueberry)', 6: 'var(--aubergine)', 7: 'var(--beetroot)',
}

/** Full-screen sheet over the current tab. Escape and the back button close it. */
export function Sheet({ title, onClose, children, footer, compact }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; compact?: boolean }) {
  const head = useRef<HTMLHeadingElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onClose)
  // After useSheet: it notes the focused element first, to give focus back on close.
  useEffect(() => {
    head.current?.focus()
  }, [])
  return (
    <div className={compact ? 'r-sheet r-sheet--compact' : 'r-sheet'} ref={dialogRef} role="dialog" aria-modal="true" aria-label={title}>
      <SheetHeader title={title} onClose={onClose} titleRef={head} />
      <div className="r-sheet-body">{children}</div>
      {footer ? <div className="r-sheet-foot">{footer}</div> : null}
    </div>
  )
}

export function Confirm({ title, body, confirm, cancel, onConfirm, onCancel, danger = true }: { title: string; body: string; confirm: string; cancel: string; onConfirm: () => void; onCancel: () => void; danger?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onCancel)
  // After useSheet: it notes the focused element first, to give focus back on close.
  useEffect(() => ref.current?.focus(), [])
  return (
    <div className="r-scrim" ref={dialogRef} role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="r-dialog">
        <h3>{title}</h3>
        <p>{body}</p>
        <div className="r-dialog-actions">
          <button type="button" className="r-btn r-btn--quiet" onClick={onCancel} ref={ref}>
            {cancel}
          </button>
          <button type="button" className={danger ? 'r-btn r-btn--danger' : 'r-btn'} onClick={onConfirm}>
            {confirm}
          </button>
        </div>
      </div>
    </div>
  )
}

type ErrKey =
  | 'recipes.error.offline' | 'recipes.error.quota' | 'recipes.error.busy' | 'recipes.error.aiFailed' | 'recipes.error.rate' | 'recipes.error.turnstile' | 'recipes.error.fetch'
  | 'recipes.error.noRecipe' | 'recipes.error.badRequest' | 'recipes.error.tooLarge' | 'recipes.error.image' | 'recipes.error.server' | 'recipes.error.generic'

const ERROR_KEY: Record<string, ErrKey> = {
  network: 'recipes.error.offline',
  server: 'recipes.error.server',
  ai_quota_exhausted: 'recipes.error.quota',
  ai_busy: 'recipes.error.busy',
  ai_failed: 'recipes.error.aiFailed',
  rate_limited: 'recipes.error.rate',
  turnstile_failed: 'recipes.error.turnstile',
  fetch_failed: 'recipes.error.fetch',
  no_recipe: 'recipes.error.noRecipe',
  bad_request: 'recipes.error.badRequest',
  too_large: 'recipes.error.tooLarge',
}

export function errorKey(e: unknown): ErrKey {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'recipes.error.offline'
  if (e instanceof ImageDecodeError) return 'recipes.error.image'
  return e instanceof ApiError ? (ERROR_KEY[e.code] ?? 'recipes.error.generic') : 'recipes.error.generic'
}

/** Friendly import error. Offers typing the recipe in, which always works. */
export function ImportError({ error, onTypeIt }: { error: unknown; onTypeIt: () => void }) {
  const { t } = useT()
  const key = errorKey(error)
  return (
    <div className="r-error" role="alert">
      <p>{t(key)}</p>
      <button type="button" className="r-btn r-btn--quiet" onClick={onTypeIt}>
        {t('recipes.typeItIn')}
      </button>
    </div>
  )
}

/** Why nothing went to Bring!, for the recipe screen. */
export function bringFailureKey(e: unknown, online: boolean) {
  if (!online) return 'recipes.bring.why.offline'
  const code = e instanceof ApiError ? e.code : undefined
  if (code === 'network') return 'recipes.bring.why.network'
  if (code === 'turnstile_failed') return 'recipes.bring.why.turnstile'
  if (code === 'rate_limited') return 'recipes.bring.why.rate'
  return 'recipes.bring.why.other'
}

const EFFORT_WORDS: Record<string, 'quick' | 'normal' | 'slow'> = { quick: 'quick', normal: 'normal', slow: 'slow', schnell: 'quick', gemütlich: 'slow', gemuetlich: 'slow', langsam: 'slow' }

/** Sentence case: first letter up, the rest down. Short all-caps words (BBQ) stay as they are. */
export function sentenceCase(s: string): string {
  const x = s.trim()
  if (!x) return x
  if (x.length <= 4 && x === x.toUpperCase()) return x
  return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()
}

/** One label for a tag chip: an effort word becomes the translated effort label, anything else is sentence case. */
export function tagLabel(tag: string, t: (key: 'recipes.effort.quick' | 'recipes.effort.normal' | 'recipes.effort.slow') => string): string {
  const word = tag.trim().toLowerCase()
  // Own keys only: a tag such as 'constructor' or '__proto__' must not resolve to an Object.prototype member.
  const effort = Object.hasOwn(EFFORT_WORDS, word) ? EFFORT_WORDS[word] : undefined
  return effort ? t(`recipes.effort.${effort}`) : sentenceCase(tag)
}
