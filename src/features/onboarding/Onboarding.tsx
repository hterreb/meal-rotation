import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, StorageError } from '../../db/db'
import { seedStaples } from '../../db/pantry'
import { seedStarters } from '../../db/recipes'
import { SETTINGS_ID } from '../../db/types'
import { updateSettings } from '../../db/settings'
import { CATALOG, COMMON_STAPLES } from '../../domain/catalog'
import { STARTERS } from '../../domain/starters'
import { useT, weekdayName } from '../../i18n'
import { RECIPE_SOURCES } from '../recipes/sources'
import { PantryScanSheet } from '../pantry/PantryScanSheet'
import { TimeBudgetChips } from '../settings/TimeBudgetChips'
import '../settings/settings.css'
import { Magnet } from '../../components/Magnet'
import { ItemSymbol } from '../../components/ItemSymbol'
import { mainItemOf } from '../../domain/recipeSymbol'
import './onboarding.css'

// The common staples first and ticked, then the rest unticked.
const STAPLES = [
  ...COMMON_STAPLES.map((id) => CATALOG.find((i) => i.id === id)!),
  ...CATALOG.filter((i) => i.staple && !COMMON_STAPLES.includes(i.id)),
]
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

const TURNS = (['chickpea-curry', 'sausage-traybake', 'tomato-pasta'] as const).map((key) => STARTERS.find((x) => x.key === key)!)
const WHEN = ['onboarding.turns.first', 'onboarding.turns.second', 'onboarding.turns.third'] as const

/** A picture of the rotation: three dinners take turns on Monday. Nothing in it can be pressed. */
function TakingTurns() {
  const { t, lang } = useT()
  return (
    <figure className="onb-turns" aria-label={t('onboarding.turns.label')}>
      <ol>
        {TURNS.map((s, i) => (
          <li key={s.key}>
            <span className="onb-turns-when">{t(WHEN[i])}</span>
            <div className="day">
              <Magnet weekday={1} className="day-magnet" />
              <div className="card">
                <ItemSymbol itemId={mainItemOf({ tags: s.en }) ?? ''} name={s[lang].title} size={24} />
                <span className="card-text">
                  <span className="card-title">{s[lang].title}</span>
                  <span className="card-meta">{t('week.minutes', { n: s.totalTime })}</span>
                </span>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="onb-turns-when">{t('onboarding.turns.again')}</p>
    </figure>
  )
}

function Onboarding() {
  const { t, lang } = useT()
  const [step, setStep] = useState(0)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(COMMON_STAPLES))
  const [picked, setPicked] = useState<Set<string>>(() => new Set(STARTERS.map((s) => s.key)))
  const [scanning, setScanning] = useState(false)

  const finish = () => void updateSettings({ onboardingDone: true })
  const next = () => (step < TOTAL - 1 ? setStep(step + 1) : finish())
  // One save per step: a double tap on "Start planning" would add every starter twice. The button stays enabled, so it keeps the focus.
  const saving = useRef(false)
  useEffect(() => {
    saving.current = false
  }, [step])
  const save = async (write: () => Promise<void>) => {
    if (saving.current) return
    saving.current = true
    try {
      await write()
    } catch (e) {
      saving.current = false
      throw e
    }
    next()
  }
  const nextPantry = () => save(() => seedStaples([...ticked]))
  const nextStarters = () => save(() => seedStarters([...picked], lang))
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
            <TakingTurns />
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
