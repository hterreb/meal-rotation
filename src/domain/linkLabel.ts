// Whether the linked item says more than the ingredient line itself (recipe screen: show the link only then).
import { isFiller, stem, tokenize } from './match'

/** Words that name the food: no filler words, plural stems. */
const key = (text: string): string => {
  const tokens = tokenize(text)
  const core = tokens.filter((t) => !isFiller(t))
  return (core.length ? core : tokens).map(stem).join(' ')
}

/**
 * False when the item text (without its note) names the item: "lemon" and "Lemon", "extra virgin olive oil" and "Olive oil".
 * `names` holds every name of the item (EN, DE or the own name), so a German line does not repeat in an English UI.
 */
export function linkAddsInfo(itemText: string, names: readonly string[]): boolean {
  const own = key(itemText.split(/[,(]/)[0])
  return !names.some((n) => key(n) === own)
}
