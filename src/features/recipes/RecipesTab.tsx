import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Recipe } from '../../db/types'
import { EmptyState } from '../../components/EmptyState'
import { AppHeader } from '../../components/AppHeader'
import { RecipeMeta, RecipeThumb } from '../../components/RecipeCard'
import { pantryMatch } from '../../domain/suggest'
import { useT } from '../../i18n'
import { emptyDraft, type RecipeDraft } from './draft'
import { ImportLinkSheet, ImportPictureSheet } from './ImportSheets'
import { RecipeDetail } from './RecipeDetail'
import { ReviewScreen } from './ReviewScreen'
import { clearSharedUrl, consumeSharedUrl } from './share'
import { icons, Sheet } from './ui'
import './recipes.css'

type View =
  | { kind: 'none' }
  | { kind: 'add' }
  | { kind: 'link'; url?: string }
  | { kind: 'pictures' }
  | { kind: 'review'; draft: RecipeDraft }
  | { kind: 'detail'; id: string }

function RecipeCard({ recipe, match, onOpen }: { recipe: Recipe; match?: { have: number; total: number }; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="r-card" onClick={onOpen}>
        <RecipeThumb recipe={recipe} className="r-card-pic" />
        <span className="r-card-title">{recipe.title}</span>
        <span className="r-card-meta">
          <RecipeMeta recipe={recipe} match={match} showEffort />
        </span>
      </button>
    </li>
  )
}

export function RecipesTab() {
  const { t } = useT()
  const recipes = useLiveQuery(() => db.recipes.orderBy('title').toArray(), [])
  const lines = useLiveQuery(() => db.ingredientLines.toArray(), [])
  const inStock = useLiveQuery(async () => new Set((await db.pantryItems.where('state').equals('in stock').toArray()).map((p) => p.itemId)), [])
  const matchOf = (id: string) => (lines && inStock ? pantryMatch(lines.filter((l) => l.recipeId === id), inStock) : undefined)
  const [view, setView] = useState<View>(() => {
    const url = consumeSharedUrl()
    return url ? { kind: 'link', url } : { kind: 'none' }
  })
  const close = () => {
    clearSharedUrl()
    setView({ kind: 'none' })
  }
  const typeIt = () => setView({ kind: 'review', draft: emptyDraft() })
  const draftToReview = (draft: RecipeDraft) => {
    clearSharedUrl()
    setView({ kind: 'review', draft })
  }

  return (
    <>
      <AppHeader
        title={t('recipes.title')}
        action={
          <button type="button" className="r-btn r-btn--sm" onClick={() => setView({ kind: 'add' })}>
            {icons.plus}
            <span>{t('recipes.add')}</span>
          </button>
        }
      />

      {recipes && recipes.length === 0 ? <EmptyState message={t('recipes.empty')} /> : null}
      <ul className="r-grid">
        {(recipes ?? []).map((r) => <RecipeCard key={r.id} recipe={r} match={matchOf(r.id)} onOpen={() => setView({ kind: 'detail', id: r.id })} />)}
      </ul>

      {view.kind === 'add' ? (
        <Sheet title={t('recipes.add')} onClose={close} compact>
          <ul className="r-choices">
            <li><button type="button" className="r-choice" onClick={() => setView({ kind: 'link' })}>{icons.link}<span>{t('recipes.add.link')}</span></button></li>
            <li><button type="button" className="r-choice" onClick={() => setView({ kind: 'pictures' })}>{icons.camera}<span>{t('recipes.add.picture')}</span></button></li>
            <li><button type="button" className="r-choice" onClick={typeIt}>{icons.pencil}<span>{t('recipes.add.type')}</span></button></li>
          </ul>
        </Sheet>
      ) : null}
      {view.kind === 'link' ? <ImportLinkSheet initialUrl={view.url} onClose={close} onDraft={draftToReview} onTypeIt={typeIt} /> : null}
      {view.kind === 'pictures' ? <ImportPictureSheet onClose={close} onDraft={draftToReview} onTypeIt={typeIt} /> : null}
      {view.kind === 'detail' ? (
        <RecipeDetail recipeId={view.id} onClose={close} onEdit={(draft) => setView({ kind: 'review', draft })} />
      ) : null}
      {view.kind === 'review' ? (
        <ReviewScreen
          key={view.draft.id ?? 'new'}
          initial={view.draft}
          onClose={() => setView(view.draft.id ? { kind: 'detail', id: view.draft.id } : { kind: 'none' })}
        />
      ) : null}
    </>
  )
}
