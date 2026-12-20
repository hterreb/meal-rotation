// Correct any value of one serving (nutrition spec §4 "Editable"). Empty fields keep the estimate; "Back to the estimate" clears all.
import { useState } from 'react'
import { setUserNutrition } from '../../db/recipes'
import type { NutritionFacts, NutritionValues, Recipe } from '../../db/types'
import { roundEnergy } from '../../domain/nutrition'
import { useT, type TextKey } from '../../i18n'
import { Sheet } from '../recipes/ui'
import { parseNumber } from './helpers'
import './nutrition.css'

const FIELDS = ['energyKcal', 'fat', 'saturates', 'carbohydrate', 'sugars', 'fibre', 'protein', 'salt', 'servingWeight'] as const

export function NutritionEditSheet({ recipe, facts, hideCalories, onClose }: { recipe: Recipe; facts?: NutritionFacts; hideCalories: boolean; onClose: () => void }) {
  const { t } = useT()
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((k) => [k, recipe.userNutrition?.[k] !== undefined ? String(recipe.userNutrition[k]) : ''])),
  )
  const [saving, setSaving] = useState(false)
  const placeholder = (k: (typeof FIELDS)[number]): string => {
    const v = facts?.[k]
    if (v === undefined || (k === 'energyKcal' && hideCalories)) return ''
    return String(k === 'energyKcal' ? roundEnergy(v) : Math.round(v * 10) / 10)
  }
  async function save(values: Partial<Record<keyof NutritionValues, number>> | undefined) {
    setSaving(true)
    await setUserNutrition(recipe.id, values)
    onClose()
  }
  const submit = () => void save(Object.fromEntries(FIELDS.map((k) => [k, parseNumber(text[k])])))
  return (
    <Sheet
      title={t('nutrition.edit.title')}
      onClose={onClose}
      footer={
        <div className="r-actions r-actions--col">
          <button type="button" className="r-btn" disabled={saving} onClick={submit}>{t('nutrition.edit.save')}</button>
          {recipe.userNutrition ? <button type="button" className="r-btn r-btn--quiet" disabled={saving} onClick={() => void save(undefined)}>{t('nutrition.edit.reset')}</button> : null}
        </div>
      }
    >
      <form className="n-form" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <p className="r-note">{t('nutrition.edit.hint')}</p>
        {FIELDS.map((k) => (
          <label key={k} className="r-field">
            <span>{t(`nutrition.edit.${k}` as TextKey)}</span>
            <input className="r-input" type="text" inputMode="decimal" value={text[k]} placeholder={placeholder(k)} onChange={(e) => setText({ ...text, [k]: e.target.value })} />
          </label>
        ))}
      </form>
    </Sheet>
  )
}
