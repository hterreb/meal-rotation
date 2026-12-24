// Shared pieces of the "Recipe card" (design doc, Components): thumbnail with initial fallback, and the meta line
// (time, effort, pantry match). Week cards and the Recipes grid both use them; each keeps its own layout.
import { useEffect, useState, type ReactNode } from 'react'
import type { Recipe } from '../db/types'
import { mainItemOf } from '../domain/recipeSymbol'
import { effortOf } from '../domain/suggest'
import { useT, type TextKey } from '../i18n'
import { ItemSymbol } from './ItemSymbol'
import './recipe-card.css'

type T = (key: TextKey, params?: Record<string, string | number>) => string

export function minutesText(t: T, minutes: number | undefined): string | undefined {
  if (!minutes) return undefined
  if (minutes < 60) return t('week.minutes', { n: minutes })
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? t('week.hours', { n: h }) : t('week.hoursMinutes', { h, m })
}

function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return setUrl(undefined)
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

/** Recipe picture; without one the symbol of its main ingredient, or else the first letter, on a wash. A `size` gives a fixed square; without it the CSS class sizes it. */
export function RecipeThumb({ recipe, size, className }: { recipe: Recipe; size?: number; className?: string }) {
  const url = useObjectUrl(recipe.image)
  const style = size ? { width: size, height: size } : undefined
  const cls = (base: string) => [base, className].filter(Boolean).join(' ')
  const item = recipe.image ? undefined : mainItemOf(recipe)
  if (item) {
    return (
      <span className={cls('thumb thumb--symbol')} style={style} aria-hidden="true">
        <ItemSymbol itemId={item} name={recipe.title} />
      </span>
    )
  }
  return url ? (
    <img className={cls('thumb')} src={url} alt="" style={style} draggable={false} />
  ) : (
    <span className={cls('thumb thumb--letter')} style={size ? { ...style, fontSize: size * 0.42 } : undefined} aria-hidden="true">
      {recipe.title.trim().charAt(0).toUpperCase()}
    </span>
  )
}

/** Up to two smart-tag chips: effort (translated), then main ingredient or cuisine. Only the library card asks for them (design doc: day and tray cards carry none). */
function TagChips({ recipe }: { recipe: Recipe }) {
  const { t } = useT()
  const second = recipe.tags.mainIngredient || recipe.tags.cuisine
  return (
    <span className="tag-chips">
      <span className="r-tag">{t(`recipes.effort.${effortOf(recipe)}`)}</span>
      {second && <span className="r-tag">{second}</span>}
    </span>
  )
}

/** Time, pantry match and (with showEffort) tag chips, as small spans. Wrap them in the layout's own meta element. */
export function RecipeMeta({ recipe, match, showEffort, lead }: { recipe: Recipe; match?: { have: number; total: number }; showEffort?: boolean; lead?: ReactNode }) {
  const { t } = useT()
  const time = minutesText(t, recipe.totalTime)
  return (
    <>
      {lead}
      {time && <span>{time}</span>}
      {showEffort && <TagChips recipe={recipe} />}
      {match && match.total > 0 && <span>{t('week.atHome', { have: match.have, total: match.total })}</span>}
    </>
  )
}
