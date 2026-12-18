import { useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { seedStaples } from '../../db/pantry'
import { SETTINGS_ID } from '../../db/types'
import { updateSettings } from '../../db/settings'
import { CATALOG } from '../../domain/catalog'
import { useT } from '../../i18n'
import { PantryScanSheet } from '../pantry/PantryScanSheet'
import { TimeBudgetChips } from '../settings/TimeBudgetChips'
import '../settings/settings.css'
import './onboarding.css'

const STAPLES = CATALOG.filter((i) => i.staple)
const TOTAL = 3

/** Shows children once settings are loaded and onboarding is done; otherwise the onboarding. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const loaded = useLiveQuery(async () => ({ row: await db.settings.get(SETTINGS_ID) }), [])
  if (!loaded) return null
  if (loaded.row?.onboardingDone) return <>{children}</>
  return <Onboarding />
}

function Onboarding() {
  const { t, lang } = useT()
  const [step, setStep] = useState(0)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(STAPLES.map((i) => i.id)))
  const [scanning, setScanning] = useState(false)

  const finish = () => void updateSettings({ onboardingDone: true })
  const next = () => (step < TOTAL - 1 ? setStep(step + 1) : finish())
  const nextPantry = async () => {
    await seedStaples([...ticked])
    next()
  }
  const toggle = (id: string) =>
    setTicked((prev) => {
      const n = new Set(prev)
      if (!n.delete(id)) n.add(id)
      return n
    })

  return (
    <div className="onb">
      <header className="onb-head">
        <span className="onb-step">{t('onboarding.step', { n: step + 1, total: TOTAL })}</span>
        <button type="button" className="btn btn-quiet" onClick={finish}>{t('onboarding.skip')}</button>
      </header>
      <div className="onb-body">
        {step === 0 && (
          <>
            <h1 className="display">{t('onboarding.welcome.title')}</h1>
            <p>{t('onboarding.welcome.body')}</p>
          </>
        )}
        {step === 1 && (
          <>
            <h1 className="display">{t('onboarding.pantry.title')}</h1>
            <p>{t('onboarding.pantry.body')}</p>
            <ul className="onb-staples">
              {STAPLES.map((i) => (
                <li key={i.id}>
                  <label>
                    <input type="checkbox" checked={ticked.has(i.id)} onChange={() => toggle(i.id)} />
                    {i.name[lang]}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        {step === 2 && (
          <>
            <h1 className="display">{t('onboarding.budget.title')}</h1>
            <p>{t('onboarding.budget.body')}</p>
            <TimeBudgetChips />
          </>
        )}
      </div>
      <footer className="onb-foot">
        {step === 1 && (
          <button type="button" className="btn btn-quiet" onClick={() => setScanning(true)}>{t('onboarding.pantry.scan')}</button>
        )}
        <button type="button" className="btn" onClick={() => (step === 1 ? void nextPantry() : next())}>
          {step === TOTAL - 1 ? t('onboarding.done') : t('onboarding.next')}
        </button>
      </footer>
      {scanning && (
        <PantryScanSheet
          onDone={() => {
            setScanning(false)
            next()
          }}
          onClose={() => setScanning(false)}
        />
      )}
    </div>
  )
}
