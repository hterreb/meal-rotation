import { useEffect } from 'react'
import { useSettings } from '../db/settings'
import { detectLanguage, translate, translatePlural, type Language, type Params } from './core'
import type { TextKey } from './en'

export { APP_NAME } from '../config/app'
export { detectLanguage, interpolate, translate, translatePlural, type Language, type Params } from './core'
export { formatDate, weekdayName } from './format'
export type { TextKey } from './en'

/** Active language: the setting, else the browser language. */
export function useLanguage(): Language {
  const { language } = useSettings()
  return language ?? detectLanguage()
}

/** Keep <html lang> in step with the active language. Call once, in App. */
export function useHtmlLang(): void {
  const lang = useLanguage()
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
}

export function useT() {
  const lang = useLanguage()
  return {
    lang,
    t: (key: TextKey, params?: Params) => translate(lang, key, params),
    plural: (base: string, count: number, params?: Params) => translatePlural(lang, base, count, params),
  }
}
