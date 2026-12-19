import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { applyScan } from '../../db/pantry'
import { scanPantry, ApiError } from '../../api/client'
import { useSheet } from '../../components/sheetStack'
import { ItemSymbol } from '../../components/ItemSymbol'
import { useT, type TextKey } from '../../i18n'
import { SheetHeader } from '../../components/SheetHeader'
import { ImageDecodeError, UPLOAD_EDGE, downscale } from '../recipes/images'
import { buildReview, hasExactName, searchEntries, SCAN_CONFIDENT, type ReviewFind } from './search'
import { useItemEntries } from './useItemEntries'
import { useOnline } from './useOnline'
import { CameraIcon, CheckIcon, CloseIcon, PlusIcon } from './icons'
import './pantry.css'

const MAX_PHOTOS = 6
const PRIVACY_FLAG = 'meal-chaser.pantry.privacySeen'

const seenPrivacy = () => {
  try { return localStorage.getItem(PRIVACY_FLAG) === '1' } catch { return false }
}
const rememberPrivacy = () => {
  try { localStorage.setItem(PRIVACY_FLAG, '1') } catch { /* private mode: show the notice again next time */ }
}

const ERROR_KEYS = ['ai_quota_exhausted', 'ai_busy', 'ai_failed', 'rate_limited', 'turnstile_failed', 'too_large', 'network'] as const
function errorKey(e: unknown): TextKey {
  if (e instanceof ImageDecodeError) return 'pantry.error.image'
  const code = e instanceof ApiError ? e.code : undefined
  return (ERROR_KEYS as readonly string[]).includes(code ?? '') ? (`pantry.error.${code}` as TextKey) : 'pantry.error.generic'
}

type Step = 'privacy' | 'capture' | 'working' | 'review'

export interface PantryScanSheetProps {
  /** Called after the user confirmed and the pantry was updated. */
  onDone: (confirmedItemIds: string[]) => void
  onClose: () => void
}

export function PantryScanSheet({ onDone, onClose }: PantryScanSheetProps) {
  const { t, plural, lang } = useT()
  const online = useOnline()
  const entries = useItemEntries()
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries])
  const pantry = useLiveQuery(() => db.pantryItems.toArray(), [])
  const usedIds = useLiveQuery(async () => new Set((await db.ingredientLines.toArray()).flatMap((l) => (l.itemId ? [l.itemId] : []))), [])

  const [step, setStep] = useState<Step>(() => (seenPrivacy() ? 'capture' : 'privacy'))
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState<string | null>(null)
  const [finds, setFinds] = useState<{ itemId: string; confidence: number }[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [added, setAdded] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews])

  useSheet(dialogRef, onClose)

  const inStock = useMemo(() => new Set((pantry ?? []).filter((p) => p.state === 'in stock').map((p) => p.itemId)), [pantry])
  const review = useMemo(
    () => buildReview(finds, usedIds ?? new Set(), new Set(byId.keys())),
    [finds, usedIds, byId],
  )

  const addPhotos = (list: FileList | null) => {
    if (!list) return
    // Copy now: the input is reset right after, which empties the live FileList.
    const picked = Array.from(list).filter((f) => f.type.startsWith('image/'))
    setFiles((cur) => [...cur, ...picked].slice(0, MAX_PHOTOS))
  }

  const runScan = async () => {
    setError(null)
    setStep('working')
    try {
      const small = await Promise.all(files.map((f) => downscale(f, UPLOAD_EDGE)))
      const result = await scanPantry(small, lang)
      const r = buildReview(result, new Set(), new Set(byId.keys()))
      setFinds(result)
      setSelected(new Set(r.confident.map((f) => f.itemId)))
      setAdded([])
      setStep('review')
    } catch (e) {
      setError(t(errorKey(e)))
      setStep('capture')
    }
  }

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const addMissed = (id: string) => {
    if (!review.confident.some((f) => f.itemId === id) && !review.uncertain.some((f) => f.itemId === id) && !added.includes(id)) setAdded((a) => [...a, id])
    setSelected((cur) => new Set(cur).add(id))
    setQuery('')
  }

  const confirm = async () => {
    setSaving(true)
    const ids = [...selected]
    await applyScan(ids, { photoCount: files.length, finds })
    onDone(ids)
  }

  const itemRow = (id: string, sub?: string, extra?: ReviewFind) => {
    const on = selected.has(id)
    return (
      <li key={id}>
        <button type="button" className="p-row" role="checkbox" aria-checked={on} onClick={() => toggle(id)}>
          <span className={`p-check ${on ? 'is-on' : 'is-off'}`}>{on ? <CheckIcon /> : null}</span>
          <span className={!on && extra && extra.confidence < SCAN_CONFIDENT ? 'p-row-icon is-unsure' : 'p-row-icon'}>
            <ItemSymbol itemId={id} name={byId.get(id)?.name ?? id} aisle={byId.get(id)?.aisle} />
          </span>
          <span className="p-row-main">
            <span className="p-row-title">{byId.get(id)?.name ?? id}</span>
            {(sub || extra?.used) && <span className="p-row-sub">{[extra?.used ? t('pantry.scan.review.used') : '', sub].filter(Boolean).join(' · ')}</span>}
          </span>
        </button>
      </li>
    )
  }
  const haveNote = (id: string) => (inStock.has(id) ? t('pantry.scan.review.have') : undefined)

  const q = query.trim()
  const results = q ? searchEntries(entries, q, 8) : []

  const title = step === 'review' ? t('pantry.scan.review.title') : t('pantry.scan.title')
  const confirmLabel = plural('pantry.scan.confirm', selected.size)

  return (
    <div className="p-sheet" role="dialog" aria-modal="true" aria-label={title} ref={dialogRef} tabIndex={-1}>
      <div className="p-sheet-inner">
        <SheetHeader title={title} onClose={onClose} />

        {step === 'privacy' && (
          <>
            <div className="p-sheet-body">
              <div className="p-card">
                <h3>{t('pantry.scan.privacy.title')}</h3>
                <p>{t('pantry.scan.privacy.body')}</p>
              </div>
            </div>
            <div className="p-sheet-foot">
              <button type="button" className="p-btn" onClick={() => { rememberPrivacy(); setStep('capture') }}>{t('pantry.scan.privacy.ok')}</button>
            </div>
          </>
        )}

        {step === 'capture' && (
          <>
            <div className="p-sheet-body">
              <p className="p-tip">{t('pantry.scan.tip')}</p>
              <div className="p-actions">
                <label className={`p-btn p-btn--quiet${files.length >= MAX_PHOTOS ? ' is-disabled' : ''}`} aria-disabled={files.length >= MAX_PHOTOS}>
                  <CameraIcon />
                  {t('pantry.scan.camera')}
                  <input className="p-sr" type="file" accept="image/*" capture="environment" disabled={files.length >= MAX_PHOTOS} onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} />
                </label>
                <label className="p-btn p-btn--quiet" aria-disabled={files.length >= MAX_PHOTOS}>
                  {t('pantry.scan.library')}
                  <input className="p-sr" type="file" accept="image/*" multiple disabled={files.length >= MAX_PHOTOS} onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} />
                </label>
              </div>
              {files.length > 0 && (
                <>
                  <ul className="p-thumbs">
                    {previews.map((src, i) => (
                      <li className="p-thumb" key={src}>
                        <img src={src} alt={t('pantry.scan.preview', { n: i + 1 })} />
                        <button type="button" aria-label={t('pantry.scan.remove', { n: i + 1 })} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>
                          <span><CloseIcon /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="p-note">{t('pantry.scan.count', { count: files.length, max: MAX_PHOTOS })}</p>
                </>
              )}
              {error && <p className="p-error" role="alert">{error}</p>}
              {!online && <p className="p-note">{t('pantry.offline')}</p>}
            </div>
            <div className="p-sheet-foot">
              <button type="button" className="p-btn" disabled={files.length === 0 || !online} onClick={() => void runScan()}>{t('pantry.scan.go')}</button>
            </div>
          </>
        )}

        {step === 'working' && (
          <div className="p-sheet-body">
            <div className="p-busy" role="status"><span className="p-spin" aria-hidden="true" />{t('pantry.scan.working')}</div>
          </div>
        )}

        {step === 'review' && (
          <>
            <div className="p-sheet-body">
              {review.confident.length + review.uncertain.length === 0 && <p className="p-note">{t('pantry.scan.review.none')}</p>}
              {review.confident.length > 0 && (
                <section className="p-group">
                  <h2>{t('pantry.scan.review.sure')}</h2>
                  <ul className="p-list">{review.confident.map((f) => itemRow(f.itemId, haveNote(f.itemId), f))}</ul>
                </section>
              )}
              {review.uncertain.length > 0 && (
                <section className="p-group">
                  <h2>{t('pantry.scan.review.unsure')}</h2>
                  <ul className="p-list">{review.uncertain.map((f) => itemRow(f.itemId, haveNote(f.itemId), f))}</ul>
                </section>
              )}
              {added.length > 0 && (
                <section className="p-group">
                  <h2>{t('pantry.scan.review.added')}</h2>
                  <ul className="p-list">{added.map((id) => itemRow(id, haveNote(id)))}</ul>
                </section>
              )}
              <section className="p-group">
                <h2>{t('pantry.scan.review.missed')}</h2>
                <div className="p-search">
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label={t('pantry.search.label')}
                    placeholder={t('pantry.search.placeholder')}
                    autoComplete="off"
                    autoCapitalize="none"
                  />
                </div>
                {q && (
                  <ul className="p-list">
                    {results.map((e) => (
                      <li key={e.id}>
                        <button type="button" className="p-row" onClick={() => addMissed(e.id)}>
                          <span className="p-check is-add"><PlusIcon /></span>
                          <span className="p-row-main"><span className="p-row-title">{e.name}</span></span>
                        </button>
                      </li>
                    ))}
                    {!hasExactName(entries, q) && (
                      <li>
                        <button
                          type="button"
                          className="p-row"
                          onClick={() => { void createOwn(q).then((id) => addMissed(id)) }}
                        >
                          <span className="p-check is-add"><PlusIcon /></span>
                          <span className="p-row-main"><span className="p-row-title">{t('pantry.add', { name: q })}</span></span>
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </section>
            </div>
            <div className="p-sheet-foot">
              <p className="p-note" style={{ margin: 0, textAlign: 'center' }}>{t('pantry.scan.review.hint')}</p>
              <button type="button" className="p-btn" disabled={selected.size === 0 || saving} onClick={() => void confirm()}>{confirmLabel}</button>
              <button type="button" className="p-btn p-btn--quiet" onClick={() => { setStep('capture'); setFiles([]) }}>{t('pantry.scan.retry')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** A name typed in the review that is not in the catalog becomes an own item (not in stock until confirmed). */
async function createOwn(name: string): Promise<string> {
  const existing = (await db.items.toArray()).find((i) => i.name.toLowerCase() === name.toLowerCase())
  if (existing) return existing.id
  const id = `own-${crypto.randomUUID()}`
  await db.items.put({ id, name, aisle: 'other', synonyms: [] })
  return id
}
