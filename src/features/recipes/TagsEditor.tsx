import type { Effort, RecipeTags } from '../../db/types'
import { useT } from '../../i18n'

const EFFORTS: Effort[] = ['quick', 'normal', 'slow']

/** Smart tags: three free-text tags and the effort. Used in review and in the detail sheet. */
export function TagsEditor({ tags, onChange }: { tags: RecipeTags; onChange: (tags: RecipeTags) => void }) {
  const { t } = useT()
  const text = (k: 'dishType' | 'mainIngredient' | 'cuisine', label: string) => (
    <label className="r-field" key={k}>
      <span className="r-label">{label}</span>
      <input className="r-input" value={tags[k] ?? ''} onChange={(e) => onChange({ ...tags, [k]: e.target.value })} />
    </label>
  )
  return (
    <div className="r-tags-editor">
      <div className="r-field">
        <span className="r-label" id="r-effort-label">{t('recipes.tag.effort')}</span>
        <div className="r-seg" role="group" aria-labelledby="r-effort-label">
          {EFFORTS.map((e) => (
            <button key={e} type="button" aria-pressed={tags.effort === e} className={tags.effort === e ? 'is-on' : ''} onClick={() => onChange({ ...tags, effort: tags.effort === e ? undefined : e })}>
              {t(`recipes.effort.${e}`)}
            </button>
          ))}
        </div>
      </div>
      {text('dishType', t('recipes.tag.dishType'))}
      {text('mainIngredient', t('recipes.tag.mainIngredient'))}
      {text('cuisine', t('recipes.tag.cuisine'))}
    </div>
  )
}
