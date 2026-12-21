// The Nutrition block of the settings sheet (nutrition spec §9). Off by default; the sub-settings show only while it is on.
import { useState } from 'react'
import { updateSettings, useSettings } from '../../db/settings'
import { BALANCE_CHECKS, type BalanceCheck, type CompositionTable, type NutritionSettings as Settings } from '../../db/types'
import { useT, type TextKey } from '../../i18n'
import './nutrition.css'

export function NutritionSettingsBlock() {
  const { t } = useT()
  const n = useSettings().nutrition
  const [statement, setStatement] = useState(false)
  const set = (patch: Partial<Settings>) => updateSettings({ nutrition: { ...n, ...patch } })
  const toggleCheck = (c: BalanceCheck, on: boolean) => set({ checksOff: on ? n.checksOff.filter((x) => x !== c) : [...n.checksOff, c] })
  return (
    <section className="n-settings" aria-labelledby="n-settings-title">
      <h3 id="n-settings-title">{t('nutrition.settings.title')}</h3>
      <label className="field field-row">
        <span>
          {t('nutrition.settings.enabled')}
          <small>{t('nutrition.settings.enabled.hint')}</small>
        </span>
        <input type="checkbox" role="switch" checked={n.enabled} onChange={(e) => { setStatement(e.target.checked); void set({ enabled: e.target.checked }) }} />
      </label>
      {n.enabled && statement && (
        <div className="n-statement" role="status">
          <p>{t('nutrition.statement')}</p>
          <p>{t('nutrition.statement.special')}</p>
          <p>{t('nutrition.statement.order')}</p>
          <button type="button" className="btn" onClick={() => { setStatement(false); void set({ balancedOrder: true }) }}>{t('nutrition.statement.orderYes')}</button>{' '}
          <button type="button" className="btn btn-quiet" onClick={() => setStatement(false)}>{t('nutrition.statement.orderNo')}</button>
        </div>
      )}
      {n.enabled && (
        <div className="n-sub">
          <label className="field field-row">
            <span>{t('nutrition.settings.cards')}</span>
            <input type="checkbox" role="switch" checked={n.showCaloriesOnCards} disabled={n.hideCalories} onChange={(e) => void set({ showCaloriesOnCards: e.target.checked })} />
          </label>
          <label className="field field-row">
            <span>
              {t('nutrition.settings.hide')}
              <small>{t('nutrition.settings.hide.hint')}</small>
            </span>
            <input type="checkbox" role="switch" checked={n.hideCalories} onChange={(e) => void set({ hideCalories: e.target.checked })} />
          </label>
          <label className="field field-row">
            <span>
              {t('nutrition.settings.order')}
              <small>{t('nutrition.settings.order.hint')}</small>
            </span>
            <input type="checkbox" role="switch" checked={n.balancedOrder} onChange={(e) => void set({ balancedOrder: e.target.checked })} />
          </label>
          <fieldset className="n-checks">
            <legend>{t('nutrition.settings.checks')}</legend>
            {BALANCE_CHECKS.map((c) => (
              <label key={c} className="field field-row">
                <span>{t(`nutrition.check.${c}` as TextKey)}</span>
                <input type="checkbox" role="switch" checked={!n.checksOff.includes(c)} onChange={(e) => void toggleCheck(c, e.target.checked)} />
              </label>
            ))}
          </fieldset>
          <label className="field">
            <span>{t('nutrition.settings.table')}</span>
            <select value={n.table === 'usda' ? 'auto' : n.table ?? 'auto'} onChange={(e) => void set({ table: e.target.value === 'auto' ? undefined : (e.target.value as CompositionTable) })}>
              <option value="auto">{t('nutrition.table.auto')}</option>
              <option value="cofid">{t('nutrition.table.cofid')}</option>
              <option value="bls">{t('nutrition.table.bls')}</option>
            </select>
          </label>
        </div>
      )}
    </section>
  )
}
