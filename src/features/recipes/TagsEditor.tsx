import { useEffect, useRef, useState } from 'react'
import { DEVICES, type Device, type Effort, type RecipeTags } from '../../db/types'
import { useT } from '../../i18n'

const EFFORTS: Effort[] = ['quick', 'normal', 'slow']

/**
 * A text field that keeps its text to itself and saves on blur, Enter and when it goes away (the sheet closes at once),
 * so a write per key cannot move the cursor.
 */
function DeferredInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value)
  const saved = useRef(value)
  const latest = useRef({ text, onSave })
  latest.current = { text, onSave }
  const commit = useRef(() => {
    const { text, onSave } = latest.current
    if (text === saved.current) return
    saved.current = text
    onSave(text)
  }).current
  useEffect(() => commit, [commit])
  return <input className="r-input" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
}

/** Smart tags: three free-text tags, the effort and the appliance. Used in review and in the detail sheet. */
export function TagsEditor({ tags, onChange, deferText }: { tags: RecipeTags; onChange: (tags: RecipeTags) => void; deferText?: boolean }) {
  const { t } = useT()
  // The latest tags, also before a saved change has come back: a tap right after a text field must not undo it.
  const latest = useRef(tags)
  latest.current = tags
  const set = (patch: Partial<RecipeTags>) => {
    latest.current = { ...latest.current, ...patch }
    onChange(latest.current)
  }
  const text = (k: 'dishType' | 'mainIngredient' | 'cuisine', label: string) => (
    <label className="r-field" key={k}>
      <span className="r-label">{label}</span>
      {deferText
        ? <DeferredInput value={tags[k] ?? ''} onSave={(v) => set({ [k]: v })} />
        : <input className="r-input" value={tags[k] ?? ''} onChange={(e) => set({ [k]: e.target.value })} />}
    </label>
  )
  return (
    <div className="r-tags-editor">
      <div className="r-field">
        <span className="r-label" id="r-effort-label">{t('recipes.tag.effort')}</span>
        <div className="r-seg" role="group" aria-labelledby="r-effort-label">
          {EFFORTS.map((e) => (
            <button key={e} type="button" aria-pressed={tags.effort === e} className={tags.effort === e ? 'is-on' : ''} onClick={() => set({ effort: tags.effort === e ? undefined : e })}>
              {t(`recipes.effort.${e}`)}
            </button>
          ))}
        </div>
      </div>
      <label className="r-field">
        <span className="r-label">{t('recipes.tag.device')}</span>
        <select className="r-input" value={tags.device ?? ''} onChange={(e) => set({ device: (e.target.value || undefined) as Device | undefined })}>
          <option value="">{t('recipes.device.none')}</option>
          {DEVICES.map((d) => <option key={d} value={d}>{t(`recipes.device.${d}`)}</option>)}
        </select>
      </label>
      {text('dishType', t('recipes.tag.dishType'))}
      {text('mainIngredient', t('recipes.tag.mainIngredient'))}
      {text('cuisine', t('recipes.tag.cuisine'))}
    </div>
  )
}
