import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { DEFAULT_SETTINGS, SETTINGS_ID, type Settings } from './types'

export type SettingsValues = Omit<Settings, 'id'>

/** Live settings with defaults when no row exists yet. */
export function useSettings(): SettingsValues & { loaded: boolean } {
  // Wrapped so "no row yet" (loaded) differs from "still loading" (undefined).
  const res = useLiveQuery(async () => ({ row: await db.settings.get(SETTINGS_ID) }), [])
  return { ...DEFAULT_SETTINGS, ...res?.row, loaded: res !== undefined }
}

export async function getSettings(): Promise<SettingsValues> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get(SETTINGS_ID)) }
}

export async function updateSettings(partial: Partial<SettingsValues>): Promise<void> {
  // One rw transaction so concurrent updates serialize instead of overwriting each other.
  await db.transaction('rw', db.settings, async () => {
    const current = { ...DEFAULT_SETTINGS, ...(await db.settings.get(SETTINGS_ID)) }
    await db.settings.put({ ...current, ...partial, id: SETTINGS_ID })
  })
}
