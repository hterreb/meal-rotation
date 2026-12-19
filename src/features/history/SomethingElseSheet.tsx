import { useId, useRef, useState } from 'react'
import { useSheet } from '../../components/sheetStack'
import { SheetHeader } from '../../components/SheetHeader'
import { useT } from '../../i18n'
import type { SomethingElseSheetProps } from './index'

/** What was cooked instead: type a name, or pick a recipe from the library (the filter is the same field). */
export function SomethingElseSheet({ plannedTitle, recipes, onSave, onClose }: SomethingElseSheetProps) {
  const { t } = useT()
  const ref = useRef<HTMLDivElement>(null)
  useSheet(ref, onClose)
  const id = useId()
  const [name, setName] = useState('')
  const [recipeId, setRecipeId] = useState<string | undefined>()
  const q = name.trim().toLowerCase()
  const shown = recipes.filter((r) => !q || r.title.toLowerCase().includes(q)).sort((a, b) => a.title.localeCompare(b.title))
  const title = name.trim()
  const save = () => title && onSave(recipeId ? { recipeId, title } : { title })
  return (
    <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
      <SheetHeader
        title={t('history.else.title')}
        titleId={`${id}-t`}
        onClose={onClose}
        action={<button type="button" className="btn" disabled={!title} onClick={save}>{t('history.save')}</button>}
      />
      <div className="sheet-body">
        {plannedTitle && <p className="fine">{t('history.else.instead', { title: plannedTitle })}</p>}
        <label className="field">
          <span>{t('history.else.name')}</span>
          <input className="h-input" type="text" value={name} autoFocus onChange={(e) => { setName(e.target.value); setRecipeId(undefined) }} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
        </label>
        <section className="field">
          <span id={`${id}-l`}>{t('history.else.pick')}</span>
          {shown.length === 0 ? (
            <small>{t('history.else.none')}</small>
          ) : (
            <ul className="h-pick" aria-labelledby={`${id}-l`}>
              {shown.map((r) => (
                <li key={r.id}>
                  <button type="button" className="menu-item" aria-pressed={recipeId === r.id} onClick={() => { setName(r.title); setRecipeId(r.id) }}>
                    <span className="menu-label">{r.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
