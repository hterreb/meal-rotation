// The nutrition block of the recipe screen (nutrition spec §6): label, five rows, plus points, source line, notes.
import { useState } from 'react'
import { ApiError } from '../../api/client'
import type { IngredientLine, NutritionNote, Recipe } from '../../db/types'
import { roundEnergy, roundGrams, roundSalt } from '../../domain/nutrition'
import { useT, type TextKey } from '../../i18n'
import { MEASURES, notesOf, rowsOf, type NoteView } from './helpers'
import { NutritionCapsule } from './NutritionCapsule'
import { NutritionEditSheet } from './NutritionEditSheet'
import { useNutrition } from './useNutrition'
import './nutrition.css'

type MatchResult = { matched: number; tried: number }

/** `onMatchAgain`: links the lines that have no food yet (the recipes feature supplies it; it may call the AI). */
export function NutritionSection({ recipe, lines, onMatchAgain }: {
  recipe: Recipe
  lines: readonly IngredientLine[]
  onMatchAgain?: () => Promise<MatchResult>
}) {
  const { t } = useT()
  const n = useNutrition()
  const [editing, setEditing] = useState(false)
  const [matching, setMatching] = useState(false)
  const [matchMsg, setMatchMsg] = useState<{ text: string; alert?: boolean }>()
  const entry = n.entryOf(recipe.id)
  if (!n.on || entry.status === 'off' || entry.status === 'loading') return null
  const hide = n.settings.hideCalories
  const { facts, rating } = entry
  const edit = (
    <button type="button" className="r-link n-edit" onClick={() => setEditing(true)}>{t('nutrition.edit')}</button>
  )
  const noteList = (views: NoteView[]) => (
    <ul className="n-notes">
      {views.map((x, i) => (
        <li key={i}>
          {x.kind === 'saltAssumed'
            ? t('nutrition.note.saltAssumed')
            : t(`nutrition.note.${x.kind}` as TextKey, { line: 'line' in x ? x.line : '', n: 'grams' in x && x.grams !== undefined ? roundSalt(x.grams) : '' })}
        </li>
      ))}
    </ul>
  )
  // Match again: only when a line that could not be counted has no food linked yet.
  const rawNotes: readonly NutritionNote[] = facts?.assumptions ?? entry.notes ?? []
  const blockedIds = new Set(rawNotes.filter((x) => x.kind === 'unmatched' || x.kind === 'noWeight').map((x) => x.lineId))
  const canMatch = !!onMatchAgain && lines.some((l) => blockedIds.has(l.id) && !l.itemId)
  async function matchAgain() {
    setMatching(true)
    setMatchMsg(undefined)
    try {
      const r = await onMatchAgain!()
      setMatchMsg({ text: r.matched ? t('nutrition.matchAgain.done', { n: r.matched, total: r.tried }) : t('nutrition.matchAgain.none') })
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      const key = offline ? 'nutrition.matchAgain.offline' : e instanceof ApiError && e.code === 'ai_quota_exhausted' ? 'nutrition.matchAgain.quota' : 'nutrition.matchAgain.failed'
      setMatchMsg({ text: t(key), alert: true })
    } finally {
      setMatching(false)
    }
  }
  const match = (canMatch || matchMsg) && (
    <div className="n-match">
      {canMatch && (
        <button type="button" className="btn" disabled={matching} onClick={() => void matchAgain()}>
          {t(matching ? 'nutrition.matchAgain.busy' : 'nutrition.matchAgain')}
        </button>
      )}
      {matchMsg && <p role={matchMsg.alert ? 'alert' : 'status'}>{matchMsg.text}</p>}
    </div>
  )
  let body
  if (entry.status === 'noServings') {
    body = <p className="n-empty">{t('nutrition.noServings')}</p>
  } else if (!facts || !rating) {
    const blocked = notesOf(entry.notes ?? [], lines, false).filter((x) => x.kind === 'unmatched' || x.kind === 'noWeight')
    body = (
      <>
        <p className="n-empty"><strong>{t('nutrition.notEnough.title')}</strong>{t('nutrition.notEnough.body')}</p>
        {blocked.length > 0 && (
          <>
            <p className="n-notes-title">{t('nutrition.notEnough.lines')}</p>
            {noteList(blocked)}
            <p className="n-fine">{t('nutrition.notEnough.fix')}</p>
          </>
        )}
        {match}
        {edit}
      </>
    )
  } else {
    const capsule = n.capsuleOf(recipe.id)
    const rows = rowsOf(facts, rating)
    const notes = notesOf(facts.assumptions, lines, !!entry.saltAssumed)
    const fibre = facts.fibre
    body = (
      <>
        <div className="n-head">
          {capsule && <NutritionCapsule {...capsule} showKcal={false} />}
          {!hide && <span>{t('nutrition.kcalLine', { kcal: roundEnergy(facts.energyKcal) })}</span>}
        </div>
        <table className="n-table">
          <thead>
            <tr>
              <th scope="col">{t('nutrition.col.measure')}</th>
              <th scope="col">{t('nutrition.col.amount')}</th>
              <th scope="col">{t('nutrition.col.share')}</th>
              <th scope="col">{t('nutrition.col.level')}</th>
            </tr>
          </thead>
          <tbody>
            {MEASURES.map((m) => {
              const r = rows.find((x) => x.measure === m)!
              const hidden = m === 'energy' && hide
              return (
                <tr key={m}>
                  <th scope="row">{t(`nutrition.measure.${m}` as TextKey)}</th>
                  <td>{hidden ? <span aria-label={t('nutrition.hidden')}>–</span> : t(r.unit === 'kcal' ? 'nutrition.amount.kcal' : 'nutrition.amount.g', { n: r.amount })}</td>
                  <td>{hidden ? <span aria-label={t('nutrition.hidden')}>–</span> : t('nutrition.share', { n: r.share })}</td>
                  <td><span className={`n-level n-level--${r.level}`}>{t(`nutrition.level.${r.level}` as TextKey)}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <ul className="n-plus" aria-label={t('nutrition.plus.title')}>
          <li>
            <b>{t('nutrition.plus.fibre')}</b>: {fibre !== undefined ? t('nutrition.amount.g', { n: roundGrams(fibre) }) : '–'}, {t(rating.plus.fibre ? 'nutrition.plus.yes' : 'nutrition.plus.no')}
          </li>
          <li>
            <b>{t('nutrition.plus.vegetables')}</b>: {t('nutrition.amount.g', { n: roundGrams(facts.vegetableGrams) })}, {t(rating.plus.vegetables ? 'nutrition.plus.yes' : 'nutrition.plus.no')}
          </li>
        </ul>
        <p className="n-fine">
          {facts.origin === 'user' ? t('nutrition.source.user') : facts.origin === 'recipe' ? t('nutrition.source.recipe') : t('nutrition.source.calculated', { table: n.source?.name ?? '' })}
          {facts.calculationDiffers ? ` ${t('nutrition.source.differs')}` : ''}
        </p>
        {notes.length > 0 && (
          <>
            <p className="n-notes-title">{t('nutrition.notes.title')}</p>
            {noteList(notes)}
          </>
        )}
        {match}
        {edit}
      </>
    )
  }
  return (
    <section className="n-section" aria-labelledby="n-title">
      <h3 id="n-title">{t('nutrition.title')}</h3>
      {body}
      {editing && <NutritionEditSheet recipe={recipe} facts={facts} hideCalories={hide} onClose={() => setEditing(false)} />}
    </section>
  )
}
