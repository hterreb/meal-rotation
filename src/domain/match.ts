// Deterministic ingredient -> catalog item matcher (spec §7). The free first pass; an AI pass handles leftovers.
// Precision before coverage: a wrong link can hide an item the user needs to buy, so only a
// whole-phrase match against a name or synonym counts. "coconut milk" never falls back to "milk".

import { CATALOG } from './catalog'

/**
 * Minimum confidence for an itemId. Scores: 1.0 whole phrase equals a name or synonym,
 * 0.9 equal after dropping filler words ("fresh", "extra virgin", "frisch"), 0.5 a catalog term
 * appears inside a longer phrase (never linked). 0.8 admits only the first two tiers.
 */
export const MATCH_THRESHOLD = 0.8

export interface MatchResult {
  /** Set only when confidence >= MATCH_THRESHOLD. */
  itemId?: string
  confidence: number
}

const EXACT = 1
const CLEANED = 0.9
const PARTIAL = 0.5

/** Lower case, umlauts and ß to ASCII, other diacritics dropped, tokens split on non-alphanumerics. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** Light EN + DE plural stemmer. Applied to both catalog and input, so it only has to be consistent. */
export function stem(token: string): string {
  let t = token
  if (t.length > 3) {
    if (/(ches|shes|sses|xes|oes)$/.test(t)) t = t.slice(0, -2)
    else if (/[^suiy]s$/.test(t)) t = t.slice(0, -1)
  }
  if (t.length > 4) {
    if (t.endsWith('y')) t = t.slice(0, -1) + 'i'
    else if (t.endsWith('en')) t = t.slice(0, -2)
    else if (t.endsWith('n') || t.endsWith('e')) t = t.slice(0, -1)
  }
  return t
}

const FILLER_WORDS = new Set([
  'fresh', 'extra', 'virgin', 'vergine', 'native', 'natives', 'nativ', 'organic', 'bio', 'large', 'small', 'medium', 'big',
  'ripe', 'finely', 'roughly', 'coarsely', 'chopped', 'diced', 'sliced', 'peeled', 'grated', 'of', 'the', 'some',
  'von', 'vom', 'etwas', 'gehackt', 'gehackte', 'gehackter', 'gehacktes', 'gewuerfelt', 'gewuerfelte', 'geschaelt', 'geschaelte',
  'geschnitten', 'geschnittene', 'geraspelt', 'geraspelte', 'gerieben', 'geriebene', 'geriebener', 'geriebenes',
])
const FILLER_PATTERN = /^(frisch|reif|gross|klein|mittelgross|bio)(e|er|es|en|em)?$/

function isFiller(token: string): boolean {
  return FILLER_WORDS.has(token) || FILLER_PATTERN.test(token)
}

const key = (tokens: string[]): string => tokens.map(stem).join(' ')

/** stemmed phrase -> item id. The first item to claim a phrase keeps it. */
const INDEX = new Map<string, string>()
/** Phrases claimed by more than one item; must stay empty (checked in tests). */
export const INDEX_COLLISIONS: string[] = []

for (const item of CATALOG) {
  for (const phrase of [item.name.en, item.name.de, ...item.synonyms]) {
    const k = key(tokenize(phrase))
    if (!k) continue
    const owner = INDEX.get(k)
    if (owner === undefined) INDEX.set(k, item.id)
    else if (owner !== item.id) INDEX_COLLISIONS.push(`${k}: ${owner} / ${item.id}`)
  }
}

const INDEX_TOKEN_LISTS = [...INDEX.keys()].map((k) => k.split(' '))

function containsRun(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length >= haystack.length) return false
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((t, j) => haystack[i + j] === t)) return true
  }
  return false
}

/** Matches the item part of an ingredient line ("olive oil", "Frühlingszwiebeln") to the catalog. */
export function matchIngredient(itemText: string): MatchResult {
  // Notes after a comma or in parentheses never decide the item.
  const head = (itemText ?? '').split(/[,(]/)[0]
  const tokens = tokenize(head)
  if (tokens.length === 0) return { confidence: 0 }

  const exact = INDEX.get(key(tokens))
  if (exact) return { itemId: exact, confidence: EXACT }

  const core = tokens.filter((t) => !isFiller(t))
  if (core.length > 0) {
    const cleaned = INDEX.get(key(core))
    if (cleaned) return { itemId: cleaned, confidence: CLEANED }
  }

  const stemmed = (core.length ? core : tokens).map(stem)
  if (INDEX_TOKEN_LISTS.some((k) => containsRun(stemmed, k))) return { confidence: PARTIAL }
  return { confidence: 0 }
}
