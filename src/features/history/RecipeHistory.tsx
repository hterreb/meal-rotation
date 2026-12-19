import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { toDateKey } from '../../domain/rotation'
import { recipeHistory, stageOf } from '../../domain/weeks'
import { formatDate, useT } from '../../i18n'

/** "Cooked 6 times. Last: Tue 8 Dec." with the dates below (feature spec §7). Live: a tick elsewhere updates it. */
export function RecipeHistory({ recipeId }: { recipeId: string }) {
  const { t, lang, plural } = useT()
  const plans = useLiveQuery(() => db.weekPlans.toArray(), [])
  const batches = useLiveQuery(() => db.cookedBatches.toArray(), [])
  if (!plans || !batches) return null
  const locale = typeof navigator === 'undefined' ? 'en' : navigator.language
  const h = recipeHistory(plans, batches, recipeId, toDateKey(new Date()), locale)
  const last = h.last && formatDate(lang, h.last)
  const line = !h.last ? t(plans.some((p) => stageOf(p) === 'past' && !p.noRecord) ? 'history.recipe.none' : 'history.empty') : h.cooked === 0 ? t('history.recipe.plannedOnly', { date: last! }) : plural('history.recipe.cooked', h.cooked, { date: last! })
  return (
    <section className="h-recipe" aria-labelledby="h-recipe-h">
      <h3 className="r-section" id="h-recipe-h">{t('history.recipe.title')}</h3>
      <p className="r-note">{line}</p>
      {h.entries.length > 0 && (
        <ul className="h-recipe-list">
          {h.entries.map((e, i) => (
            <li key={`${e.date}-${i}`}>
              <span>{formatDate(lang, e.date)}</span>
              {e.kind !== 'cooked' && <span className="h-kind">{t(e.kind === 'planned' ? 'history.recipe.kind.planned' : 'history.recipe.kind.alsoCooked')}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
