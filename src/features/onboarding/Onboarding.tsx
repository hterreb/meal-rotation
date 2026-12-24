import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, StorageError } from '../../db/db'
import { seedStaples } from '../../db/pantry'
import { seedStarters } from '../../db/recipes'
import { SETTINGS_ID } from '../../db/types'
import { updateSettings } from '../../db/settings'
import { CATALOG } from '../../domain/catalog'
import { STARTERS } from '../../domain/starters'
import { useT, weekdayName } from '../../i18n'
import { RECIPE_SOURCES } from '../recipes/sources'
import { PantryScanSheet } from '../pantry/PantryScanSheet'
import { TimeBudgetChips } from '../settings/TimeBudgetChips'
import '../settings/settings.css'
import { Magnet } from '../../components/Magnet'
import './onboarding.css'

const STAPLES = CATALOG.filter((i) => i.staple)
const TOTAL = 4

/** Shows children once settings are loaded and onboarding is done; otherwise the onboarding. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const loaded = useLiveQuery(async () => ({ row: await db.settings.get(SETTINGS_ID) }), [])
  // A slow open stays pending and shows nothing; only a failed open is an error.
  const [failed, setFailed] = useState<StorageError>()
  useEffect(() => {
    db.open().catch((e) => setFailed(new StorageError(e)))
  }, [])
  if (failed) throw failed
  if (!loaded) return null
  if (loaded.row?.onboardingDone) return <>{children}</>
  return <Onboarding />
}

/** Decorative practice: one magnet and one day card. Tap or Enter puts dinner on the day, again lifts it. Saves nothing. */
function PracticeDay() {
  const { t, lang } = useT()
  const [placed, setPlaced] = useState(false)
  const day = weekdayName(lang, 1)
  const dish = t('onboarding.practice.dish')
  return (
    <div className="onb-practice">
      <div className="day">
        <Magnet weekday={1} className="day-magnet" />
        <button
          type="button"
          className={placed ? 'card onb-card is-settle' : 'card card--free onb-card'}
          aria-label={placed ? t('onboarding.practice.labelPlaced', { dish, day }) : t('onboarding.practice.labelFree', { dish, day })}
          onClick={() => setPlaced(!placed)}
        >
          {placed ? (
            <span className="card-text">
              <span className="card-title">{dish}</span>
              <span className="card-meta">{day}</span>
            </span>
          ) : (
            t('onboarding.practice.free')
          )}
        </button>
      </div>
      <p className="onb-practice-note" role="status">
        {placed ? t('onboarding.practice.placed', { dish, day }) : t('onboarding.practice.hint', { day })}
      </p>
    </div>
  )
}

function Onboarding() {
  const { t, lang } = useT()
  const [step, setStep] = useState(0)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(STAPLES.map((i) => i.id)))
  const [picked, setPicked] = useState<Set<string>>(() => new Set(STARTERS.map((s) => s.key)))
  const [scanning, setScanning] = useState(false)

  const finish = () => void updateSettings({ onboardingDone: true })
  const next = () => (step < TOTAL - 1 ? setStep(step + 1) : finish())
  const nextPantry = async () => {
    await seedStaples([...ticked])
    next()
  }
  const nextStarters = async () => {
    await seedStarters([...picked], lang)
    next()
  }
  const flip = (prev: Set<string>, id: string) => {
    const n = new Set(prev)
    if (!n.delete(id)) n.add(id)
    return n
  }
  const toggle = (id: string) => setTicked((prev) => flip(prev, id))
  const source = RECIPE_SOURCES[lang]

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
            <PracticeDay />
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
        {step === 3 && (
          <>
            <h1 className="display">{t('onboarding.starters.title')}</h1>
            <p>{t('onboarding.starters.body')}</p>
            <ul className="onb-starters">
              {STARTERS.map((s) => (
                <li key={s.key}>
                  <label>
                    <input type="checkbox" checked={picked.has(s.key)} onChange={() => setPicked((prev) => flip(prev, s.key))} />
                    <span>
                      {s[lang].title}
                      <small>{weekdayName(lang, s.weekday)} · {t(`recipes.device.${s.device}`)}</small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <p>
              {t('onboarding.starters.more')} <a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}</a>
            </p>
          </>
        )}
      </div>
      <footer className="onb-foot">
        {step === 1 && (
          <button type="button" className="btn btn-quiet" onClick={() => setScanning(true)}>{t('onboarding.pantry.scan')}</button>
        )}
        <button type="button" className="btn" onClick={() => (step === 1 ? void nextPantry() : step === 3 ? void nextStarters() : next())}>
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
