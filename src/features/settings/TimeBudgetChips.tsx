import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { DEFAULT_TIME_BUDGETS, type TimeBudget, type Weekday } from '../../db/types'
import { useT, weekdayName, type TextKey } from '../../i18n'
import './chips.css'

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7]
const ORDER: TimeBudget[] = ['quick', 'normal', 'slow']
const DAY_COLOR = ['tomato', 'carrot', 'corn', 'basil', 'blueberry', 'aubergine', 'beetroot']

/** Per-weekday time budget: seven chips, each cycles quick / normal / slow (defaults: Mon-Thu quick, Fri normal, Sat-Sun slow). */
export function TimeBudgetChips() {
  const { lang, t } = useT()
  const rows = useLiveQuery(() => db.dayProfiles.toArray(), [])
  const budget = (d: Weekday): TimeBudget => rows?.find((r) => r.weekday === d)?.timeBudget ?? DEFAULT_TIME_BUDGETS[d]
  const cycle = (d: Weekday) =>
    db.dayProfiles.put({ weekday: d, timeBudget: ORDER[(ORDER.indexOf(budget(d)) + 1) % ORDER.length] })
  if (!rows) return null
  return (
    <div className="chips">
      {WEEKDAYS.map((d) => (
        <button key={d} type="button" className="chip" style={{ background: `var(--${DAY_COLOR[d - 1]})` }} onClick={() => void cycle(d)}>
          <span className="chip-day">{weekdayName(lang, d, 'short')}</span>
          <span className="chip-budget">{t(`settings.budget.${budget(d)}` as TextKey)}</span>
        </button>
      ))}
    </div>
  )
}
