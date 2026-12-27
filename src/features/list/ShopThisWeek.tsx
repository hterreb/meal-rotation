// "Shop": the pantry check ("Still got these?"), then the list is built and shown.
// Used by the Week tab's primary action and by the List tab.
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ApiError, scanPantry } from '../../api/client'
import { db } from '../../db/db'
import { applyPantryAnswers, loadPantryCheck } from '../../db/list'
import { useSettings } from '../../db/settings'
import { addDays, toDateKey, weekStartFor } from '../../domain/rotation'
import type { PantryCheckItem } from '../../domain/shoppingList'
import { keepHistoryOnClose, useSheet } from '../../components/sheetStack'
import { formatDate, useT } from '../../i18n'
import { SheetHeader } from '../../components/SheetHeader'
import { ImageDecodeError, UPLOAD_EDGE, downscale } from '../recipes/images'
import { listTitle, sendWeekToBring } from './send'
import { TickIcon, errorKey, recipeNames, useOnline } from './util'
import { ItemSymbol } from '../../components/ItemSymbol'
import './list.css'

export interface ShopThisWeekProps {
  /** Monday-or-locale-first-day key 'YYYY-MM-DD'. Defaults to the current week. */
  weekStart?: string
  /** Called when the sheet is gone (also after the check finished). */
  onClose: () => void
  /** Called after the list was built, so the host can switch to the List tab. */
  onShowList?: () => void
}

const MAX_WEEKS = 8

/** Same rule as the Week tab: the week that holds today, first day by the browser locale. */
export function useCurrentWeekStart(): string {
  return weekStartFor(new Date(), typeof navigator === 'undefined' ? 'en' : navigator.language)
}

export function ShopThisWeek({ weekStart, onClose, onShowList }: ShopThisWeekProps) {
  const { t, plural, lang } = useT()
  const current = useCurrentWeekStart()
  const opened = weekStart ?? current
  // The list starts at the week it was opened for. A week that is over (the List tab can still show its list)
  // counts as the current one: days before today are not shopped for.
  const listFrom = opened < current ? current : opened
  const settings = useSettings()
  // The current week starts with the number from Settings; an upcoming week was opened for itself, so with 1.
  // Fixed cap of 8 weeks (decided 19 December 2026).
  const [stepped, setWeeks] = useState<number>()
  const weeks = stepped ?? (listFrom === current ? settings.shopWeeks : 1)
  const online = useOnline()
  const [items, setItems] = useState<PantryCheckItem[] | undefined>()
  const [out, setOut] = useState<ReadonlySet<string>>(new Set())
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set()) // found by a photo
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; alert: boolean } | undefined>()
  const photoRef = useRef<HTMLInputElement>(null)
  const titles = useLiveQuery(async () => new Map((await db.recipes.toArray()).map((r) => [r.id, r.title])), [], new Map<string, string>())

  const finish = async (outIds: string[]) => {
    setBusy(true)
    await applyPantryAnswers(listFrom, outIds, weeks)
    onShowList?.()
    onClose()
  }

  // One tap: answer the open items as they stand, build the list, send it, stay on the List tab.
  const sending = useRef(false)
  const sendNow = async (outIds: string[]) => {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setMessage(undefined)
    try {
      await applyPantryAnswers(listFrom, outIds, weeks)
      onShowList?.()
      const deeplink = await sendWeekToBring(listFrom, listTitle(listFrom, weeks, t, lang), lang)
      keepHistoryOnClose() // a history step back would cancel the Bring! navigation
      onClose()
      location.href = deeplink
    } catch (e) {
      // The list is built; the user can still go on to it.
      const known = e instanceof ApiError && e.code !== 'network'
      setMessage({ text: known ? t(errorKey(e)) : t('list.fallback'), alert: true })
      sending.current = false
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!settings.loaded) return // the start value is not known yet
    let live = true
    loadPantryCheck(listFrom, weeks).then(async (found) => {
      if (!live) return
      // Building (which fixes upcoming weeks) only happens on the user's tap, never on opening or stepping.
      setItems(found)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listFrom, weeks, settings.loaded])

  const dialogRef = useRef<HTMLDivElement>(null)
  useSheet(dialogRef, onClose, items !== undefined)

  if (!items) return null

  const toggleOut = (id: string) =>
    setOut((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const onPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setMessage({ text: t('list.check.scanning'), alert: false })
    try {
      const small = await Promise.all([...files].slice(0, 6).map((f) => downscale(f, UPLOAD_EDGE)))
      const finds = await scanPantry(small, lang)
      const found = new Set(finds.map((f) => f.itemId))
      const hits = items.filter((i) => found.has(i.itemId))
      setSeen((prev) => new Set([...prev, ...hits.map((i) => i.itemId)]))
      setOut((prev) => new Set([...prev].filter((id) => !found.has(id))))
      setMessage({ text: hits.length ? t('list.check.found', { count: hits.length }) : t('list.check.found.none'), alert: false })
    } catch (e) {
      setMessage({ text: t(e instanceof ImageDecodeError ? 'list.check.image' : errorKey(e)), alert: true })
    } finally {
      setBusy(false)
      if (photoRef.current) photoRef.current.value = ''
    }
  }

  const outIds = items.filter((i) => out.has(i.itemId)).map((i) => i.itemId)
  // The first and last day this list shops for.
  const from = listFrom === current ? toDateKey(new Date()) : listFrom
  const days = t('list.check.days', { from: formatDate(lang, from), to: formatDate(lang, addDays(listFrom, 7 * weeks - 1)) })

  return (
    <div className="ls-sheet" ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('list.check.title')}>
      <SheetHeader title={t('list.check.title')} onClose={onClose} />
      <div className="ls-sheet-body">
        <p className="ls-days" aria-live="polite">{days}</p>
        <div className="ls-seg ls-weeks" role="group" aria-label={t('list.weeks.label')}>
          <button type="button" aria-label={t('list.weeks.fewer')} disabled={busy || weeks <= 1} onClick={() => setWeeks(weeks - 1)}>
            −
          </button>
          <span aria-live="polite">{plural('list.weeks.count', weeks)}</span>
          <button type="button" aria-label={t('list.weeks.more')} disabled={busy || weeks >= MAX_WEEKS} onClick={() => setWeeks(weeks + 1)}>
            +
          </button>
        </div>
        <p className="ls-msg">{t(items.length ? 'list.check.intro' : 'list.check.none')}</p>
        <ul className="ls-rows">
          {items.map((i) => {
            const name = i.names[lang]
            return (
              <li key={i.itemId} className="ls-row">
                <div className="ls-main">
                  <span className="ls-title"><span className="ls-item-icon"><ItemSymbol itemId={i.itemId} name={name} size={24} /></span>{name}</span>
                  <span className="ls-note">{recipeNames(i.recipeIds, titles)}</span>
                  {seen.has(i.itemId) && !out.has(i.itemId) && (
                    <span className="ls-note ls-seen"><TickIcon />{t('list.check.seen')}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="ls-out"
                  aria-pressed={out.has(i.itemId)}
                  aria-label={t('list.check.outOf', { name })}
                  onClick={() => toggleOut(i.itemId)}
                >
                  {t('list.check.out')}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="ls-sheet-foot">
        {message && (
          <p className={message.alert ? 'ls-msg is-alert' : 'ls-msg'} role={message.alert ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
        {!online && <p className="ls-msg">{t('list.offline')}</p>}
        {!online && items.length > 0 && <p className="ls-msg">{t('list.check.offline')}</p>}
        <input
          ref={photoRef}
          className="ls-photo-input"
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          onChange={(e) => onPhotos(e.target.files)}
          data-testid="ls-photo"
          tabIndex={-1}
        />
        {items.length > 0 && (
          <button type="button" className="ls-ghost" disabled={busy || !online} onClick={() => photoRef.current?.click()}>
            {t('list.check.photo')}
          </button>
        )}
        <button type="button" className="ls-btn" disabled={busy || !online} onClick={() => sendNow(outIds)}>
          {busy ? t('list.sending') : t('list.send')}
        </button>
        <button type="button" className="ls-ghost" disabled={busy} onClick={() => finish(outIds)}>
          {t('list.check.continue')}
        </button>
      </div>
    </div>
  )
}

