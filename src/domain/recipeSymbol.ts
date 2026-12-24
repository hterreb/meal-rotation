// The catalog item that stands for a recipe without a picture: its pantry symbol is shown instead of a letter.
import { matchIngredient } from './match'
import { symbolFor } from './symbols'

const cache = new Map<string, string | undefined>()

/**
 * The item named by the "main ingredient" tag, when it has a symbol. No match, no guess: the letter stays.
 * ponytail: tag only; read the linked ingredient lines too if many untagged recipes show letters.
 */
export function mainItemOf(recipe: { tags: { mainIngredient?: string } }): string | undefined {
  const tag = recipe.tags.mainIngredient
  if (!tag) return undefined
  if (!cache.has(tag)) {
    const id = matchIngredient(tag).itemId
    cache.set(tag, id && symbolFor(id) ? id : undefined)
  }
  return cache.get(tag)
}
