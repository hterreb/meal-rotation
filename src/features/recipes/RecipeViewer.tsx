import { useState } from 'react'
import type { RecipeDraft } from './draft'
import { RecipeDetail } from './RecipeDetail'
import { ReviewScreen } from './ReviewScreen'

/** The recipe detail sheet with its edit screen, for tabs other than Recipes (the Week board opens recipes with it). */
export function RecipeViewer({ recipeId, onClose }: { recipeId: string; onClose: () => void }) {
  const [draft, setDraft] = useState<RecipeDraft | null>(null)
  return draft ? (
    <ReviewScreen key={draft.id ?? 'new'} initial={draft} onClose={() => setDraft(null)} />
  ) : (
    <RecipeDetail recipeId={recipeId} onClose={onClose} onEdit={setDraft} />
  )
}
