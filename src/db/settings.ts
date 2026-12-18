import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { DEFAULT_SETTINGS, SETTINGS_ID, type Settings } from './types'

export type SettingsValues = Omit<Settings, 'id'>

/** Live settings with defaults when no row exists yet. */
export function useSettings(): SettingsValues {
  const row = useLiveQuery(() => db.settings.get(SETTINGS_ID), [])
  return { ...DEFAULT_SETTINGS, ...row }
}

export async function getSettings(): Promise<SettingsValues> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get(SETTINGS_ID)) }
}

export async function updateSettings(partial: Partial<SettingsValues>): Promise<void> {
  const current = await getSettings()
  await db.settings.put({ ...current, ...partial, id: SETTINGS_ID })
}
