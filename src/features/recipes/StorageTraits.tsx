import { useId, useState } from 'react'
import type { IngredientLine, Recipe } from '../../db/types'
import type { RecipeStorage } from '../../db/recipes'
import { isRiceDish } from '../../domain/leftovers'
import { useT, type TextKey } from '../../i18n'

type Freezable = NonNullable<Recipe['freezable']>
const FREEZABLE: Freezable[] = ['yes', 'no', 'unknown']
type Rice = 'auto' | 'yes' | 'no'
const RICE: Rice[] = ['auto', 'yes', 'no']

/** Storage traits of a recipe: freezes well, room temperature, cooked rice. Edited like the tags (a link opens the editor). */
export function StorageTraits({ recipe, lines, onChange }: { recipe: Recipe; lines: readonly IngredientLine[]; onChange: (p: Partial<RecipeStorage>) => void }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  const freezable = recipe.freezable ?? 'unknown'
  const rice: Rice = recipe.containsCookedRice === undefined ? 'auto' : recipe.containsCookedRice ? 'yes' : 'no'
  const days = recipe.roomTempDays ?? 2
  // What is being typed; it may be empty or out of range until the field is left.
  const [daysText, setDaysText] = useState<string>()
  const autoRice = isRiceDish({ containsCookedRice: undefined }, lines)
  const riceLabel = (r: Rice) => (r === 'auto' ? t(autoRice ? 'recipes.storage.rice.autoYes' : 'recipes.storage.rice.autoNo') : t(`recipes.storage.${r}` as TextKey))

  return (
    <div className="r-storage">
      <button type="button" className="r-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{t('recipes.storage.edit')}</button>
      {recipe.storageNote ? <p className="r-note">{recipe.storageNote}</p> : null}
      {open ? (
        <div className="r-tags-editor">
          <div className="r-field">
            <span className="r-label" id={`${id}-f`}>{t('recipes.storage.freezable')}</span>
            <div className="r-seg" role="radiogroup" aria-labelledby={`${id}-f`}>
              {FREEZABLE.map((f) => (
                <label key={f} className={freezable === f ? 'is-on' : ''}>
                  <input type="radio" className="radio-cover" name={`${id}-f`} checked={freezable === f} onChange={() => onChange({ freezable: f === 'unknown' ? undefined : f })} />
                  {t(`recipes.storage.${f}` as TextKey)}
                </label>
              ))}
            </div>
          </div>
          <div className="r-field">
            <label className="r-switch">
              <span>{t('recipes.storage.roomTemp')}</span>
              <input type="checkbox" role="switch" checked={!!recipe.keepsAtRoomTemp} onChange={(e) => onChange(e.target.checked ? { keepsAtRoomTemp: true, roomTempDays: days } : { keepsAtRoomTemp: undefined, roomTempDays: undefined })} />
            </label>
            {recipe.keepsAtRoomTemp ? (
              <label className="r-days">
                <span className="r-label">{t('recipes.storage.roomTempDays')}</span>
                <input className="r-input" type="number" inputMode="numeric" min={1} max={14} value={daysText ?? String(days)} onBlur={() => setDaysText(undefined)} onChange={(e) => {
                  setDaysText(e.target.value)
                  const n = Math.round(Number(e.target.value))
                  if (n >= 1 && n <= 14) onChange({ roomTempDays: n })
                }} />
              </label>
            ) : null}
          </div>
          <div className="r-field">
            <span className="r-label" id={`${id}-r`}>{t('recipes.storage.rice')}</span>
            <div className="r-seg" role="radiogroup" aria-labelledby={`${id}-r`}>
              {RICE.map((r) => (
                <label key={r} className={rice === r ? 'is-on' : ''}>
                  <input type="radio" className="radio-cover" name={`${id}-r`} checked={rice === r} onChange={() => onChange({ containsCookedRice: r === 'auto' ? undefined : r === 'yes' })} />
                  {riceLabel(r)}
                </label>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
