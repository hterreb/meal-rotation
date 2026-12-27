import { Fragment, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { minutesText, RecipeThumb } from '../../components/RecipeCard'
import { sendToBring } from '../../api/client'
import { db } from '../../db/db'
import { deleteRecipe, setRecipeOnWeekday, updateRecipeStorage } from '../../db/recipes'
import type { IngredientLine, Recipe, RecipeTags, Weekday } from '../../db/types'
import { WEEKDAYS } from '../../domain/rotation'
import { linkAddsInfo } from '../../domain/linkLabel'
import { effortOf } from '../../domain/suggest'
import { useT, weekdayName } from '../../i18n'
import { draftFromRecipe, lineText, type RecipeDraft } from './draft'
import { useObjectUrl } from './images'
import { MatchAgain } from './MatchAgain'
import { RecipeHistory } from '../history'
import { NutritionSection } from '../nutrition'
import { catalogNames, LinkButton, useItemNames } from './LinkPicker'
import { StorageTraits } from './StorageTraits'
import { TagsEditor } from './TagsEditor'
import { bringFailureKey, Confirm, icons, Sheet, tagLabel, WEEKDAY_COLOR } from './ui'

export function RecipeDetail({ recipeId, onClose, onEdit }: { recipeId: string; onClose: () => void; onEdit: (draft: RecipeDraft) => void }) {
  const { t, lang, plural } = useT()
  const recipe = useLiveQuery(() => db.recipes.get(recipeId), [recipeId])
  const lines = useLiveQuery(() => db.ingredientLines.where('recipeId').equals(recipeId).toArray(), [recipeId])
  const slots = useLiveQuery(() => db.rotationSlots.toArray(), [])
  const [servings, setServings] = useState<number | undefined>(undefined)
  const [confirming, setConfirming] = useState(false)
  const [editingTags, setEditingTags] = useState(false)
  const [editingLinks, setEditingLinks] = useState(false)
  const [msg, setMsg] = useState('')
  const imageUrl = useObjectUrl(recipe?.image)
  const itemName = useItemNames()

  if (!recipe || !lines) return <Sheet title="" onClose={onClose}>{null}</Sheet>

  const base = recipe.servings
  const shown = servings ?? base
  const onDays = new Set((slots ?? []).filter((s) => s.recipeIds.includes(recipe.id)).map((s) => s.weekday))
  const texts = lines.map((l) => lineText(l, base, shown, lang))
  const effort = effortOf(recipe)
  // The effort has its own pill above; chips are the other tags, in sentence case, without repeats.
  const effortText = t(`recipes.effort.${effort}`)
  const tagList = [...new Set([recipe.tags.dishType, recipe.tags.mainIngredient, recipe.tags.cuisine].filter(Boolean).map((x) => tagLabel(x as string, t)))].filter((x) => x !== effortText)

  const toggle = (w: Weekday) => setRecipeOnWeekday(recipe.id, w, !onDays.has(w))
  const setTags = (tags: RecipeTags) => {
    const clean = { ...tags }
    if (!clean.effort) delete clean.effort
    if (!clean.device) delete clean.device
    void db.recipes.update(recipe.id, { tags: clean } as Partial<Recipe>)
  }

  async function bring() {
    setMsg('')
    const payload = { title: recipe!.title, lines: texts, servings: shown ?? 4 }
    try {
      const { deeplink } = await sendToBring(payload, lang)
      window.location.href = deeplink
    } catch (e) {
      const why = t(bringFailureKey(e, navigator.onLine))
      try {
        await navigator.clipboard.writeText(`${recipe!.title}\n${texts.join('\n')}`)
        setMsg(`${why} ${t('recipes.bring.copied')}`)
      } catch {
        setMsg(`${why} ${t('recipes.bring.failed')}`)
      }
    }
  }

  // The link is shown where it tells the user something: it is missing, or the item is not what the line says.
  const showLink = (l: IngredientLine) => editingLinks || !l.itemId || linkAddsInfo(l.itemText ?? '', [...catalogNames(l.itemId), itemName(l.itemId) ?? ''])
  const facts = (
    <p className="r-meta">
      {recipe.totalTime ? <span>{minutesText(t, recipe.totalTime)}</span> : null}
      <span className={`r-tag r-tag--${effort}`}>{effortText}</span>
      {recipe.tags.device ? <span>{t(`recipes.device.${recipe.tags.device}`)}</span> : null}
    </p>
  )

  return (
    <Sheet title={recipe.title} onClose={onClose}>
      {imageUrl ? (
        <>
          <img className="r-hero" src={imageUrl} alt="" />
          {facts}
        </>
      ) : (
        <div className="r-head">
          <RecipeThumb recipe={recipe} size={56} />
          {facts}
        </div>
      )}

      <div className="r-ing-head">
        <h3 className="r-section">{t('recipes.field.ingredients')}</h3>
        {base ? (
          <div className="r-stepper" role="group" aria-label={t('recipes.field.servings')}>
            <button type="button" className="r-iconbtn" aria-label={t('recipes.servings.less')} disabled={(shown ?? 1) <= 1} onClick={() => setServings(Math.max(1, (shown ?? 1) - 1))}>{icons.minus}</button>
            <span aria-live="polite">{plural('recipes.servings', shown ?? base)}</span>
            <button type="button" className="r-iconbtn" aria-label={t('recipes.servings.more')} onClick={() => setServings((shown ?? 1) + 1)}>{icons.plus}</button>
          </div>
        ) : null}
      </div>
      <ul className="r-ing">
        {texts.map((tx, i) => (
          <Fragment key={lines[i].id}>
            {lines[i].group && lines[i].group !== lines[i - 1]?.group ? <li className="r-ing-group"><h4>{lines[i].group}</h4></li> : null}
            <li className="r-ing-row">
              <span>{tx}</span>
              {showLink(lines[i]) ? <LinkButton text={lines[i].itemText ?? ''} context={lines[i]} itemId={lines[i].itemId} name={itemName(lines[i].itemId)} /> : null}
            </li>
          </Fragment>
        ))}
      </ul>
      <div className="r-ing-tools">
        {lines.some((l) => l.itemText?.trim()) ? (
          <button type="button" className="r-link" onClick={() => setEditingLinks((v) => !v)}>
            {t(editingLinks ? 'recipes.match.editDone' : 'recipes.match.edit')}
          </button>
        ) : null}
        <MatchAgain lines={lines} />
      </div>

      {recipe.steps.length ? (
        <>
          <h3 className="r-section">{t('recipes.field.steps')}</h3>
          <ol className="r-steps">{recipe.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </>
      ) : null}

      <h3 className="r-section" id="r-days">{t('recipes.days')}</h3>
      <div className="r-daychips" role="group" aria-labelledby="r-days">
        {WEEKDAYS.map((w) => (
          <button
            key={w}
            type="button"
            className={onDays.has(w) ? 'r-magnet is-on' : 'r-magnet is-off'}
            style={onDays.has(w) ? { background: WEEKDAY_COLOR[w] } : undefined}
            aria-pressed={onDays.has(w)}
            aria-label={weekdayName(lang, w)}
            onClick={() => void toggle(w)}
          >
            {weekdayName(lang, w, 'short').slice(0, 2)}
          </button>
        ))}
      </div>

      <NutritionSection recipe={recipe} lines={lines} />

      <StorageTraits recipe={recipe} lines={lines} onChange={(p) => void updateRecipeStorage(recipe.id, p)} />

      <div className="r-tags">
        {tagList.map((tag) => <span key={tag} className="r-chip">{tag}</span>)}
        <button type="button" className="r-link" aria-expanded={editingTags} onClick={() => setEditingTags((v) => !v)}>
          {t('recipes.tags.edit')}
        </button>
      </div>
      {editingTags ? <TagsEditor tags={recipe.tags} onChange={setTags} deferText /> : null}

      <RecipeHistory recipeId={recipe.id} />

      {recipe.sourceUrl ? (
        <p><a className="r-link" href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">{t('recipes.source')}</a></p>
      ) : null}

      <div className="r-actions r-actions--col">
        <button type="button" className="r-btn" onClick={() => void bring()}>{icons.send}<span>{t('recipes.bring')}</span></button>
        {msg ? <p className="r-note" role="status">{msg}</p> : null}
        <button type="button" className="r-btn r-btn--quiet" onClick={() => onEdit(draftFromRecipe(recipe, lines, lang))}>{icons.pencil}<span>{t('recipes.edit')}</span></button>
        <button type="button" className="r-btn r-btn--quiet r-btn--danger-text" onClick={() => setConfirming(true)}>{icons.trash}<span>{t('recipes.delete')}</span></button>
      </div>

      {confirming ? (
        <Confirm
          title={t('recipes.delete.title', { title: recipe.title })}
          body={t('recipes.delete.body')}
          confirm={t('recipes.delete')}
          cancel={t('recipes.cancel')}
          onCancel={() => setConfirming(false)}
          onConfirm={async () => { await deleteRecipe(recipe.id); onClose() }}
        />
      ) : null}
    </Sheet>
  )
}
