// Import from a link and from pictures, up to the review screen.
import { useEffect, useRef, useState } from 'react'
import { importFromPictures, importFromUrl } from '../../api/client'
import { LIMITS } from '../../api/contract'
import { useT } from '../../i18n'
import { draftFromImported, type RecipeDraft } from './draft'
import { UPLOAD_EDGE, base64ToBlob, downscale, downscaleBlob, useObjectUrl } from './images'
import { icons, ImportError, Sheet } from './ui'

interface Props {
  onClose: () => void
  onDraft: (draft: RecipeDraft) => void
  onTypeIt: () => void
}

export function ImportLinkSheet({ onClose, onDraft, onTypeIt, initialUrl }: Props & { initialUrl?: string }) {
  const { t, lang } = useT()
  const [url, setUrl] = useState(initialUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const started = useRef(false)

  async function run(value = url) {
    const u = value.trim()
    if (!u || busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await importFromUrl(u, lang)
      const image = r.image ? await downscaleBlob(base64ToBlob(r.image.base64, r.image.contentType)).catch(() => undefined) : undefined
      onDraft(draftFromImported(r, { sourceType: 'url', image, sourceUrl: u }, lang))
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  // iOS has no Web Share Target: one tap reads a copied link (the browser may ask for permission).
  const canPaste = typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function'
  const [pasteError, setPasteError] = useState(false)
  async function paste() {
    setPasteError(false)
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) setUrl(text)
      else setPasteError(true)
    } catch {
      setPasteError(true)
    }
  }

  // A shared link starts the import at once.
  useEffect(() => {
    if (initialUrl && !started.current) {
      started.current = true
      void run(initialUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Sheet title={t('recipes.link.title')} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void run() }}>
        <label className="r-field">
          <span className="r-label">{t('recipes.link.label')}</span>
          <input className="r-input" type="url" inputMode="url" autoFocus placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        {canPaste ? (
          <button type="button" className="r-btn r-btn--quiet r-btn--block" onClick={() => void paste()}>{t('recipes.link.paste')}</button>
        ) : null}
        {pasteError ? <p className="r-note" role="status">{t('recipes.link.pasteFailed')}</p> : null}
        <button type="submit" className="r-btn r-btn--block" disabled={busy || !url.trim()}>
          {busy ? t('recipes.link.busy') : t('recipes.link.go')}
        </button>
      </form>
      {busy ? <p className="r-note" role="status">{t('recipes.link.wait')}</p> : null}
      {error ? <ImportError error={error} onTypeIt={onTypeIt} /> : null}
    </Sheet>
  )
}

function Thumb({ file, onRemove, label }: { file: File; onRemove: () => void; label: string }) {
  const url = useObjectUrl(file)
  return (
    <li className="r-thumb">
      {url ? <img src={url} alt="" /> : null}
      <button type="button" className="r-iconbtn r-thumb-x" aria-label={label} onClick={onRemove}>
        {icons.close}
      </button>
    </li>
  )
}

export function ImportPictureSheet({ onClose, onDraft, onTypeIt }: Props) {
  const { t, lang } = useT()
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const full = files.length >= LIMITS.importImages

  function add(list: FileList | null) {
    if (!list) return
    // Copy now: the input is reset right after, which empties the live FileList before React runs the updater.
    const picked = Array.from(list)
    setFiles((prev) => [...prev, ...picked].slice(0, LIMITS.importImages))
  }

  async function run() {
    if (!files.length || busy) return
    setBusy(true)
    setError(null)
    try {
      // Text needs more pixels to stay readable than a stored photo does.
      // One decode per file, one file at a time (12 MP photos strain iOS memory). The stored photo is derived from the smaller blob.
      const forAi: File[] = []
      const photos: File[] = []
      for (const f of files) {
        const big = await downscale(f, UPLOAD_EDGE)
        forAi.push(big)
        photos.push(await downscale(big))
      }
      const { recipe, lowConfidence } = await importFromPictures(forAi, lang)
      onDraft(draftFromImported(recipe, { sourceType: 'picture', lowConfidence, image: photos[0], photos }, lang))
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const input = (ref: typeof camera, capture: boolean) => (
    <input ref={ref} type="file" accept="image/*" multiple {...(capture ? { capture: 'environment' as const } : {})} hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} />
  )

  return (
    <Sheet title={t('recipes.picture.title')} onClose={onClose}>
      <p className="r-note">{t('recipes.picture.hint', { max: LIMITS.importImages })}</p>
      <div className="r-actions">
        <button type="button" className="r-btn r-btn--quiet" disabled={full || busy} onClick={() => camera.current?.click()}>
          {icons.camera}
          <span>{t('recipes.picture.camera')}</span>
        </button>
        <button type="button" className="r-btn r-btn--quiet" disabled={full || busy} onClick={() => library.current?.click()}>
          {icons.plus}
          <span>{t('recipes.picture.library')}</span>
        </button>
      </div>
      {input(camera, true)}
      {input(library, false)}
      {files.length ? (
        <ul className="r-thumbs">
          {files.map((f, i) => (
            <Thumb key={`${f.name}${f.size}${i}`} file={f} label={t('recipes.picture.removeN', { n: i + 1 })} onRemove={() => setFiles((p) => p.filter((_, j) => j !== i))} />
          ))}
        </ul>
      ) : null}
      <button type="button" className="r-btn r-btn--block" disabled={!files.length || busy} onClick={run}>
        {busy ? t('recipes.picture.busy') : t('recipes.picture.go')}
      </button>
      {busy ? <p className="r-note" role="status">{t('recipes.link.wait')}</p> : null}
      {error ? <ImportError error={error} onTypeIt={onTypeIt} /> : null}
    </Sheet>
  )
}
