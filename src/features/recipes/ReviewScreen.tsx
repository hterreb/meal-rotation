// One review screen for link import, picture import and typing a recipe in (spec §5).
import { Fragment, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { loadOverrides } from '../../db/links'
import { setRecipeOnWeekday } from '../../db/recipes'
import { updateSettings } from '../../db/settings'
import { CATALOG } from '../../domain/catalog'
import { useT, weekdayName } from '../../i18n'
import type { Weekday } from '../../db/types'
import type { Suggestion } from '../../domain/suggest'
import { composeRaw, hasUnsavedWork, newKey, withQty, withServings, type LineDraft, type RecipeDraft } from './draft'
import { linkLine } from '../../db/links'
import { LinkButton, useItemNames } from './LinkPicker'
import { importPageImage } from '../../api/client'
import { base64ToBlob, downscale, downscaleBlob, useObjectUrl } from './images'
import { needsAiNotice, suggestDay, saveDraft } from './save'
import { TagsEditor } from './TagsEditor'
import { Confirm, icons, Sheet, WEEKDAY_COLOR } from './ui'

const ITEM_NAME = new Map(CATALOG.map((c) => [c.id, c]))

export function ReviewScreen({ initial, onClose, onSaved }: { initial: RecipeDraft; onClose: () => void; onSaved?: (id: string) => void }) {
  const { t, lang } = useT()
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<{ id: string; suggestion?: Suggestion } | null>(null)
  const [added, setAdded] = useState<Weekday | null>(null)
  const [asking, setAsking] = useState(false)
  const [aiNotice, setAiNotice] = useState(false)
  const pic = useRef<HTMLInputElement>(null)
  const cam = useRef<HTMLInputElement>(null)
  const [pageBusy, setPageBusy] = useState(false)
  const [pageNone, setPageNone] = useState(false)
  const [photoBad, setPhotoBad] = useState(false)
  const imageUrl = useObjectUrl(draft.image)
  const overrides = useLiveQuery(loadOverrides, [])
  const itemName = useItemNames()
  const isEdit = initial.id !== undefined
  const low = (f: string) => draft.low.includes(f)
  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const setLine = (key: string, patch: Partial<LineDraft>) => setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }))
  const canSave = draft.title.trim().length > 0 && !saving

  // X, Escape and Android Back all come here. A draft that is being saved is not lost.
  const close = () => (!saving && hasUnsavedWork(draft, initial) ? setAsking(true) : onClose())

  async function save() {
    if (!canSave) return
    if (await needsAiNotice()) {
      setAiNotice(true)
      return
    }
    setSaving(true)
    try {
      const id = await saveDraft(draft, lang)
      onSaved?.(id)
      if (isEdit) {
        onClose()
        return
      }
      setSaved({ id, suggestion: await suggestDay(id, lang).catch(() => undefined) })
    } finally {
      setSaving(false)
    }
  }

  async function noticeRead() {
    setAiNotice(false)
    await updateSettings({ aiOnSave: true })
    await save()
  }

  async function addTo(weekday: Weekday) {
    if (!saved) return
    await setRecipeOnWeekday(saved.id, weekday, true)
    setAdded(weekday)
  }

  async function pickImage(files: FileList | null) {
    const f = files?.[0]
    if (f) {
      setPageNone(false)
      setPhotoBad(false)
      try {
        set('image', await downscale(f))
      } catch {
        setPhotoBad(true) // never keep an undecodable original
      }
    }
  }

  // Image-only request: the Worker fetches the page photo without the AI import.
  async function usePagePhoto() {
    setPageBusy(true)
    setPageNone(false)
    try {
      const img = await importPageImage(draft.sourceUrl.trim(), lang)
      if (img) set('image', await downscaleBlob(base64ToBlob(img.base64, img.contentType)))
      else setPageNone(true)
    } catch {
      setPageNone(true)
    } finally {
      setPageBusy(false)
    }
  }
  const canPage = /^https?:\/\//i.test(draft.sourceUrl.trim())

  if (saved) {
    const s = saved.suggestion
    const canAdd = !added && !!s
    // One primary button: "Add to <weekday>". Done is the quiet one, and the only button when there is nothing to add.
    const footer = (
      <div className="r-actions r-actions--col">
        {canAdd ? <button type="button" className="r-btn" onClick={() => addTo(s.weekday)}>{t('recipes.addTo', { weekday: weekdayName(lang, s.weekday) })}</button> : null}
        <button type="button" className={canAdd ? 'r-btn r-btn--quiet' : 'r-btn'} onClick={onClose}>{t('recipes.done')}</button>
      </div>
    )
    return (
      <Sheet title={t('recipes.saved.title')} onClose={onClose} compact footer={footer}>
        <p className="r-saved-name">{draft.title.trim()}</p>
        {added ? (
          <p className="r-note" role="status">{t('recipes.saved.added', { weekday: weekdayName(lang, added) })}</p>
        ) : s ? (
          <div className="r-suggest">
            <span className="r-magnet r-magnet--lg" style={{ background: WEEKDAY_COLOR[s.weekday] }} aria-hidden="true">{weekdayName(lang, s.weekday, 'short').slice(0, 2)}</span>
            <div>
              <p className="r-suggest-head">{t('recipes.saved.fits', { weekday: weekdayName(lang, s.weekday) })}</p>
              <p className="r-note">{reasonText(s, t, lang)}</p>
            </div>
          </div>
        ) : null}
      </Sheet>
    )
  }

  const setGroup = (index: number, text: string) =>
    setDraft((d) => {
      const old = d.lines[index].group
      let end = index
      while (d.lines[end + 1]?.group === old) end++
      // ponytail: '' keeps the field while the user retypes; toLines drops an empty group on save.
      return { ...d, lines: d.lines.map((l, i) => (i >= index && i <= end ? { ...l, group: text } : l)) }
    })

  const lineRows = draft.lines.map((l, i) => (
    <Fragment key={l.key}>
    {l.group !== undefined && l.group !== draft.lines[i - 1]?.group ? (
      <li className="r-line-group"><input className="r-input r-group-in" aria-label={t('recipes.line.group')} placeholder={t('recipes.line.group')} value={l.group} onChange={(e) => setGroup(i, e.target.value)} /></li>
    ) : null}
    <li className="r-line">
      <div className="r-line-row">
        <input className="r-input r-qty" inputMode="decimal" aria-label={t('recipes.line.quantity')} placeholder={t('recipes.line.quantity')} value={l.qty} onChange={(e) => setDraft((d) => withQty(d, l.key, e.target.value))} />
        <input className="r-input r-unit" aria-label={t('recipes.line.unit')} placeholder={t('recipes.line.unit')} value={l.unit} onChange={(e) => setLine(l.key, { unit: e.target.value })} />
        <input className="r-input r-item" aria-label={t('recipes.line.item')} placeholder={t('recipes.line.item')} value={l.item} onChange={(e) => setLine(l.key, { item: e.target.value })} />
        <button type="button" className="r-iconbtn" aria-label={t('recipes.line.remove', { line: composeRaw(l) || '-' })} onClick={() => set('lines', draft.lines.filter((x) => x.key !== l.key))}>
          {icons.close}
        </button>
      </div>
      {l.item.trim() ? <LinkButton text={l.item} context={{ unit: l.unit, note: l.note }} itemId={linkLine(l.item, { unit: l.unit, note: l.note }, overrides ?? new Map()).itemId} name={itemName(linkLine(l.item, { unit: l.unit, note: l.note }, overrides ?? new Map()).itemId)} /> : null}
      <input className="r-input r-note-in" aria-label={t('recipes.line.note')} placeholder={t('recipes.line.note')} value={l.note} onChange={(e) => setLine(l.key, { note: e.target.value })} />
    </li>
    </Fragment>
  ))

  return (
    <>
    <Sheet
      title={isEdit ? t('recipes.review.editTitle') : t('recipes.review.title')}
      onClose={close}
      footer={
        <button type="button" className="r-btn" disabled={!canSave} onClick={save}>
          {saving ? t('recipes.saving') : t('recipes.save')}
        </button>
      }
    >
      {draft.low.length > 0 ? <p className="r-note r-low-banner">{t('recipes.review.lowHint')}</p> : null}

      <label className="r-field">
        <span className="r-label">{t('recipes.field.title')}</span>
        <input className={low('title') ? 'r-input is-low' : 'r-input'} value={draft.title} onChange={(e) => set('title', e.target.value)} autoComplete="off" />
      </label>

      <div className="r-field">
        <span className="r-label">{t('recipes.field.picture')}</span>
        <div className="r-pic-row">
          {imageUrl ? <img className="r-pic" src={imageUrl} alt="" /> : <span className="r-pic r-pic--none" aria-hidden="true">{icons.camera}</span>}
          <div className="r-actions r-pic-actions">
            <button type="button" className="r-btn r-btn--quiet r-btn--sm" onClick={() => cam.current?.click()}>{t('recipes.photo.take')}</button>
            <button type="button" className="r-btn r-btn--quiet r-btn--sm" onClick={() => pic.current?.click()}>{t('recipes.photo.choose')}</button>
            {canPage ? (
              <button type="button" className="r-btn r-btn--quiet r-btn--sm" disabled={pageBusy} onClick={() => void usePagePhoto()}>
                {pageBusy ? t('recipes.photo.fromPageBusy') : t('recipes.photo.fromPage')}
              </button>
            ) : null}
            {draft.image ? <button type="button" className="r-btn r-btn--quiet r-btn--sm" onClick={() => set('image', undefined)}>{t('recipes.photo.remove')}</button> : null}
          </div>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void pickImage(e.target.files); e.target.value = '' }} />
          <input ref={pic} type="file" accept="image/*" hidden onChange={(e) => { void pickImage(e.target.files); e.target.value = '' }} />
        </div>
        {photoBad ? <p className="r-note" role="alert">{t('recipes.error.image')}</p> : null}
        {pageNone ? <p className="r-note" role="status">{t('recipes.photo.fromPageNone')}</p> : null}
        {draft.photos ? (
          <ul className="r-thumbs" aria-label={t('recipes.photo.pick')}>
            {draft.photos.map((p, i) => <PhotoChoice key={i} blob={p} n={i + 1} on={draft.image === p} label={t('recipes.photo.pickN', { n: i + 1 })} onPick={() => set('image', p)} />)}
          </ul>
        ) : null}
      </div>

      <div className="r-two">
        <label className="r-field">
          <span className="r-label">{t('recipes.field.servings')}</span>
          <input className={low('servings') ? 'r-input is-low' : 'r-input'} inputMode="numeric" value={draft.servings} onChange={(e) => setDraft((d) => withServings(d, e.target.value, lang))} />
        </label>
        <label className="r-field">
          <span className="r-label">{t('recipes.field.time')}</span>
          <input className={low('totalTime') ? 'r-input is-low' : 'r-input'} inputMode="numeric" value={draft.time} onChange={(e) => set('time', e.target.value)} />
        </label>
      </div>

      <fieldset className={low('ingredients') ? 'r-fieldset is-low' : 'r-fieldset'}>
        <legend className="r-label">{t('recipes.field.ingredients')}</legend>
        <ul className="r-lines">{lineRows}</ul>
        <button type="button" className="r-add" onClick={() => set('lines', [...draft.lines, { key: newKey(), rawText: '', qty: '', unit: '', item: '', note: '' }])}>
          {icons.plus}
          <span>{t('recipes.line.add')}</span>
        </button>
      </fieldset>

      <label className="r-field">
        <span className="r-label">{t('recipes.field.steps')}</span>
        <textarea className={low('steps') ? 'r-input is-low' : 'r-input'} rows={6} value={draft.steps} onChange={(e) => set('steps', e.target.value)} />
        <span className="r-hint">{t('recipes.field.stepsHint')}</span>
      </label>

      <label className="r-field">
        <span className="r-label">{t('recipes.field.source')}</span>
        <input className="r-input" type="url" inputMode="url" value={draft.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} />
      </label>

      <h3 className="r-section">{t('recipes.tags')}</h3>
      <TagsEditor tags={draft.tags} onChange={(tags) => set('tags', tags)} />
    </Sheet>
    {asking ? (
      <Confirm
        title={t('recipes.discard.title')}
        body={t('recipes.discard.body')}
        confirm={t('recipes.discard.confirm')}
        cancel={t('recipes.discard.cancel')}
        onConfirm={onClose}
        onCancel={() => setAsking(false)}
      />
    ) : null}
    {aiNotice ? (
      <Confirm
        title={t('recipes.ai.title')}
        body={t('recipes.ai.body')}
        confirm={t('recipes.ai.ok')}
        cancel={t('recipes.ai.back')}
        danger={false}
        onConfirm={() => void noticeRead()}
        onCancel={() => setAiNotice(false)}
      />
    ) : null}
    </>
  )
}

function PhotoChoice({ blob, on, label, onPick }: { blob: Blob; n: number; on: boolean; label: string; onPick: () => void }) {
  const url = useObjectUrl(blob)
  return (
    <li className="r-thumb">
      <button type="button" className={on ? 'r-photo-pick is-on' : 'r-photo-pick'} aria-pressed={on} aria-label={label} onClick={onPick}>
        {url ? <img src={url} alt="" /> : null}
      </button>
    </li>
  )
}

type Tr = ReturnType<typeof useT>['t']

/** Suggestion reason as one sentence. */
export function reasonText(s: Suggestion, t: Tr, lang: 'en' | 'de'): string {
  const p = { ...s.reason.params }
  if (typeof p.weekday === 'number') p.weekday = weekdayName(lang, p.weekday as Weekday)
  if (typeof p.itemId === 'string') p.item = ITEM_NAME.get(p.itemId)?.name[lang] ?? p.itemId
  return t(`recipes.${s.reason.key}` as 'recipes.reason.goodFit', p)
}

