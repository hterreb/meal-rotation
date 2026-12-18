import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { useT } from '../../i18n'
import { buildEntries, type PantryEntry } from './search'

/** Catalog + own items, named in the active language. */
export function useItemEntries(): PantryEntry[] {
  const { lang } = useT()
  const own = useLiveQuery(() => db.items.toArray(), [])
  return useMemo(() => buildEntries(lang, own ?? []), [lang, own])
}
