import { useEffect, useId, useMemo, useState } from 'react'
import { logLeftovers, previewEatBy, useRecipeTraits } from '../../db/leftovers'
import type { Place, Weekday } from '../../db/types'
import { canStore } from '../../domain/leftovers'
import { addDays, isoWeekday, toDateKey } from '../../domain/rotation'
import { MenuSheet } from '../../components/MenuSheet'
import { useT, weekdayName } from '../../i18n'
import { PLACES, loggableSplits, nextSplitPlace, placeNote } from './helpers'
import { PlaceIcon, PortionStepper } from './parts'
import './leftovers.css'

export interface LogLeftoverSheetProps {
  /** After cooking: the day's recipe. By hand: unset, the sheet asks for a recipe or a typed name. */
  recipeId?: string
  title?: string
  /** Default today; up to 7 days back. */
  cookedOn?: string
  weekStart?: string
  weekday?: Weekday
  /** Portions to start with: 0 after cooking, the extra portions after a double or triple batch. */
  initialPortions?: number
  /** 'after' = "Any left over?" after a day is marked cooked; 'manual' = Add button in the Leftovers view. */
  mode: 'after' | 'manual'
  onClose: () => void
  /** Called after the log was saved, before onClose. */
  onSaved?: () => void
}

interface Row {
  place: Place
  portions: number
}

export function LogLeftoverSheet(p: LogLeftoverSheetProps) {
  const { t, lang } = useT()
  const manual = p.mode === 'manual'
  const today = toDateKey(new Date())
  const recipes = useRecipeTraits() ?? []
  const listId = useId()

  const [name, setName] = useState(p.title ?? '')
  const [cookedOn, setCookedOn] = useState(p.cookedOn ?? today)
  const [rows, setRows] = useState<Row[]>([{ place: 'fridge', portions: p.initialPortions ?? (manual ? 1 : 0) }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [pastDay, setPastDay] = useState<string | undefined>()

  // After cooking the recipe is fixed; by hand a typed name that equals a library title links that recipe.
  const recipe = useMemo(() => {
    if (!manual) return recipes.find((r) => r.id === p.recipeId)
    const n = name.trim().toLowerCase()
    return n ? recipes.find((r) => r.title.toLowerCase() === n) : undefined
  }, [manual, recipes, p.recipeId, name])
  const recipeId = manual ? recipe?.id : p.recipeId
  const title = (manual ? name : p.title ?? recipe?.title ?? '').trim()

  // A place the chosen dish cannot go to falls back: to the fridge, or the row goes when the fridge is taken.
  useEffect(() => {
    setRows((rs) => {
      const ok = rs.filter((r, i) => canStore(r.place, recipe) || i === 0).map((r) => (canStore(r.place, recipe) ? r : { ...r, place: 'fridge' as Place }))
      return ok.filter((r, i) => ok.findIndex((o) => o.place === r.place) === i)
    })
  }, [recipe])

  const splits = loggableSplits(rows)
  const placesKey = splits.map((s) => s.place).join()

  // §4: if the cooked date already puts a leftover past its eat-by date, say so before Save.
  useEffect(() => {
    let live = true
    void Promise.all(splits.map((s) => previewEatBy(recipeId, s.place, cookedOn))).then((dates) => {
      if (!live) return
      const past = dates.filter((d): d is string => !!d && d < today).sort()
      setPastDay(past[0])
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipeId, placesKey, cookedOn, today])

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const used = rows.map((r) => r.place)
  const addPlace = nextSplitPlace(used, recipe)
  const canSave = !busy && (!manual || (title.length > 0 && splits.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(cookedOn)))

  const save = async () => {
    if (splits.length === 0) return p.onClose() // 0 portions logs nothing
    setBusy(true)
    setError(false)
    try {
      await logLeftovers({ recipeId, title, cookedOn, weekStart: p.weekStart, weekday: p.weekday, splits })
      p.onSaved?.()
      p.onClose()
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  const kitchenOff = !canStore('kitchen', recipe)
  const freezerOff = !canStore('freezer', recipe)

  return (
    <MenuSheet title={t(manual ? 'leftovers.manual.title' : 'leftovers.after.title')} onClose={p.onClose}>
      <div className="lo-form">
        {manual && (
          <>
            <label className="lo-field">
              <span>{t('leftovers.manual.dish')}</span>
              <input type="text" list={listId} value={name} placeholder={t('leftovers.manual.dish.hint')} onChange={(e) => setName(e.target.value)} autoComplete="off" />
              <datalist id={listId}>{recipes.map((r) => <option key={r.id} value={r.title} />)}</datalist>
            </label>
            <label className="lo-field">
              <span>{t('leftovers.manual.cookedOn')}</span>
              <input type="date" value={cookedOn} min={addDays(today, -7)} max={today} onChange={(e) => e.target.value && setCookedOn(e.target.value)} />
            </label>
          </>
        )}

        {rows.map((r, i) => {
          const note = r.place === 'freezer' ? placeNote('freezer', recipe) : undefined
          return (
            <fieldset className="lo-split" key={i}>
              <div className="lo-split-head">
                <PortionStepper value={r.portions} onChange={(n) => setRow(i, { portions: n })} min={0} />
                {i > 0 && (
                  <button type="button" className="lo-link" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                    {t('leftovers.place.remove')}
                  </button>
                )}
              </div>
              <div className="lo-chips" role="group" aria-label={t('leftovers.place.label')}>
                {PLACES.map((pl) => {
                  const off = !canStore(pl, recipe) || (used.includes(pl) && r.place !== pl)
                  return (
                    <button key={pl} type="button" className={r.place === pl ? 'lo-chip is-on' : 'lo-chip'} aria-pressed={r.place === pl} disabled={off} onClick={() => setRow(i, { place: pl })}>
                      <PlaceIcon place={pl} />
                      {t(`leftovers.place.${pl}`)}
                    </button>
                  )
                })}
              </div>
              {note === 'freezerUnknown' && <p className="lo-note">{t('leftovers.place.freezerUnknown')}</p>}
            </fieldset>
          )
        })}

        {kitchenOff && <p className="lo-note">{t('leftovers.place.kitchenNo')}</p>}
        {freezerOff && <p className="lo-note">{t('leftovers.place.freezerNo')}</p>}

        {addPlace && (
          <button type="button" className="lo-link lo-add-place" onClick={() => setRows((rs) => [...rs, { place: addPlace, portions: 0 }])}>
            {t('leftovers.place.add')}
          </button>
        )}

        {pastDay && (
          <p className="lo-note lo-alert" role="status">
            {t('leftovers.manual.past', { day: weekdayName(lang, isoWeekday(new Date(`${pastDay}T00:00:00`)), 'short') })}
          </p>
        )}
        {error && <p className="lo-note lo-alert" role="alert">{t('leftovers.log.error')}</p>}

        <button type="button" className="lo-primary" disabled={!canSave} onClick={() => void save()}>
          {t('leftovers.save')}
        </button>
      </div>
    </MenuSheet>
  )
}
