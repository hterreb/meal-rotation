import { APP_NAME } from '../config/app'
import { de } from './de'
import { en, type TextKey } from './en'

export type Language = 'en' | 'de'
export type Params = Record<string, string | number>

export const TABLES: Record<Language, Record<TextKey, string>> = { en, de }

/** de* -> de, everything else -> en. */
export function detectLanguage(nav: string | undefined = typeof navigator === 'undefined' ? undefined : navigator.language): Language {
  return nav?.toLowerCase().startsWith('de') ? 'de' : 'en'
}

/** Replace {param} placeholders. Unknown placeholders stay as written. */
export function interpolate(text: string, params: Params = {}): string {
  const all: Params = { appName: APP_NAME, ...params }
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in all ? String(all[k]) : m))
}

const own = (table: Record<string, string>, key: string): string | undefined => (Object.hasOwn(table, key) ? table[key] : undefined)

/** A key built at runtime may be missing: fall back to English, then to the key itself, so a bad key never throws. */
export function translate(lang: Language, key: TextKey, params?: Params): string {
  return interpolate(own(TABLES[lang], key) ?? own(TABLES.en, key) ?? key, params)
}

/**
 * Plural pick through Intl.PluralRules. Add keys as `<base>.one`, `<base>.other`
 * (plus other categories a language needs) and pass `{ count }`.
 */
export function translatePlural(lang: Language, base: string, count: number, params?: Params): string {
  const table = TABLES[lang] as Record<string, string>
  const cat = new Intl.PluralRules(lang).select(count)
  const text = table[`${base}.${cat}`] ?? table[`${base}.other`] ?? base
  return interpolate(text, { count, ...params })
}
