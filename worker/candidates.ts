// Candidate catalogue items for the AI link prompt: only items that could match the recipe's lines go to the model.
// Same normalisation as the on-device matcher (case, umlauts, plurals). Pure, no I/O.
import { CATALOG, type CatalogItem } from '../src/domain/catalog'
import { matchIngredient, stem, tokenize } from '../src/domain/match'

export const MAX_CANDIDATES = 80
const MIN_WORD = 3
/** Substring (compound word) hits need this many letters in the shorter word: "hack" in "rinderhack". */
const MIN_SUBSTRING = 4

type Entry = { item: CatalogItem; words: Set<string> }
/** Every distinct item word with the entries that contain it, so a line word is compared with each word once. */
type Index = { entries: Entry[]; vocab: [string, Entry[]][] }

const words = (text: string): string[] => [...new Set(tokenize(text).map(stem).filter((w) => w.length >= MIN_WORD))]

function buildIndex(catalog: readonly CatalogItem[]): Index {
  const entries = catalog.map((item) => ({ item, words: new Set([item.name.en, item.name.de, ...item.synonyms].flatMap(words)) }))
  const byWord = new Map<string, Entry[]>()
  for (const e of entries) for (const w of e.words) byWord.set(w, [...(byWord.get(w) ?? []), e])
  return { entries, vocab: [...byWord] }
}
// Built once per isolate: the Worker has 10 ms CPU per request on the free plan.
const DEFAULT_INDEX = buildIndex(CATALOG)

/** Hits of one line word on each entry: 2 for an equal word, 1 for a compound (one word inside the other). */
// ponytail: linear scan of the vocabulary per distinct line word: about 1 ms for 10 unmatched lines, about 11 ms at the
// 100-line maximum (Mac timing). Add a trigram index for the compound check if real link calls near the CPU limit.
function wordHits(lw: string, vocab: Index['vocab']): Map<Entry, number> {
  const hits = new Map<Entry, number>()
  for (const [w, es] of vocab) {
    const h = w === lw ? 2 : Math.min(w.length, lw.length) >= MIN_SUBSTRING && (w.includes(lw) || lw.includes(w)) ? 1 : 0
    if (h) for (const e of es) hits.set(e, (hits.get(e) ?? 0) + h)
  }
  return hits
}

/**
 * Items that could match any of the lines, most word hits first, at most `cap`. A hit is a stemmed line word equal
 * to a stemmed name or synonym word, or one contained in the other (German compounds). The matcher's own guess
 * for a line always stays in.
 */
export function candidateItems(lines: { text: string }[], cap = MAX_CANDIDATES, catalog?: readonly CatalogItem[], useMatcher = true): CatalogItem[] {
  const { entries, vocab } = catalog ? buildIndex(catalog) : DEFAULT_INDEX
  const score = new Map<Entry, number>()
  const forced = new Set<string>()
  const seen = new Map<string, Map<Entry, number>>()
  for (const line of lines) {
    const guess = useMatcher ? matchIngredient(line.text).itemId : undefined
    if (guess) forced.add(guess)
    for (const lw of words(line.text)) {
      let hits = seen.get(lw)
      if (!hits) seen.set(lw, (hits = wordHits(lw, vocab)))
      for (const [e, h] of hits) score.set(e, (score.get(e) ?? 0) + h)
    }
  }
  const forcedEntries = entries.filter((e) => forced.has(e.item.id))
  const ranked = [...score.entries()].filter(([e]) => !forced.has(e.item.id)).sort((a, b) => b[1] - a[1]).map(([e]) => e)
  return [...forcedEntries, ...ranked].slice(0, cap).map((e) => e.item)
}
