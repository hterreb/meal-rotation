// Backup and restore (product spec §10): one JSON file with every table; pictures (Blobs) as base64.
// The file is untrusted input. It is read and checked completely before the database is touched,
// and the restore is one transaction, so a failure leaves the old data as it was.
import Dexie, { type Table } from 'dexie'
import { db as appDb, setWeekStage, type MealRotationDB } from './db'
import { SETTINGS_ID, type WeekPlan } from './types'

export const BACKUP_FORMAT = 'meal-chaser-backup'
export const BACKUP_VERSION = 1
export const MAX_BACKUP_BYTES = 300 * 1024 * 1024

export type BackupProblem = 'tooLarge' | 'notBackup' | 'newer' | 'damaged'
export class BackupError extends Error {
  constructor(readonly problem: BackupProblem, detail = '') {
    super(`backup: ${problem} ${detail}`.trim())
  }
}

type Row = Record<string, unknown>
export interface Backup {
  /** When the file was saved (ISO timestamp). */
  date: string
  recipeCount: number
  tables: Record<string, Row[]>
}

// ---------- save ----------

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Replace every Blob by { $blob, type }. Call outside a transaction: it awaits non-Dexie promises. */
async function encode(v: unknown): Promise<unknown> {
  if (v instanceof Blob) return { $blob: await toBase64(v), type: v.type }
  if (Array.isArray(v)) return Promise.all(v.map(encode))
  if (typeof v !== 'object' || v === null) return v
  return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await encode(x)])))
}

export async function createBackup(now = new Date(), db: MealRotationDB = appDb): Promise<File> {
  await db.open()
  // One read transaction, so the tables fit together.
  const rows = await db.transaction('r', db.tables, () => Dexie.Promise.all(db.tables.map((t) => t.toArray())))
  const head = { format: BACKUP_FORMAT, version: BACKUP_VERSION, schemaVersion: db.verno, date: now.toISOString() }
  // Written row by row: one string for the whole library could pass the engine's string limit.
  const parts: string[] = [JSON.stringify(head).slice(0, -1), ',"tables":{']
  for (const [i, table] of db.tables.entries()) {
    parts.push(`${i ? ',' : ''}${JSON.stringify(table.name)}:[`)
    for (const [j, row] of (rows[i] as unknown[]).entries()) parts.push((j ? ',' : '') + JSON.stringify(await encode(row)))
    parts.push(']')
  }
  parts.push('}}')
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return new File(parts, `meal-chaser-backup-${day}.json`, { type: 'application/json' })
}

// ---------- row checks ----------
// Only what would crash the app or break a key. Unknown extra fields pass.

type Check = (v: unknown) => boolean
const str: Check = (v) => typeof v === 'string'
const num: Check = (v) => Number.isFinite(v)
const bool: Check = (v) => typeof v === 'boolean'
const obj: Check = (v) => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Blob)
const blob: Check = (v) => v instanceof Blob
const date: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const oneOf = (...values: unknown[]): Check => (v) => values.includes(v)
const list = (item: Check): Check => (v) => Array.isArray(v) && v.every(item)
const record = (value: Check): Check => (v) => obj(v) && Object.values(v as Row).every(value)
/** An optional field. JSON writes NaN as null, so null counts as absent and is removed. */
type Optional = Check & { optional?: true }
const opt = (check: Check): Optional => Object.assign((v: unknown) => check(v), { optional: true as const })
const shape = (fields: Record<string, Optional>): Check => (v) => {
  if (!obj(v)) return false
  const row = v as Row
  return Object.entries(fields).every(([k, check]) => {
    if (check.optional && (row[k] === null || row[k] === undefined)) {
      delete row[k]
      return true
    }
    return check(row[k])
  })
}

const weekday = oneOf(1, 2, 3, 4, 5, 6, 7)
const amount = shape({ quantity: opt(num), unit: opt(str) })
const day = shape({
  weekday,
  status: oneOf('planned', 'skipped', 'cooked', 'notCooked', 'other'),
  recipeId: opt(str),
  leftoverId: opt(str),
  portionsPlanned: opt(num),
  batchMultiplier: opt(num),
  portionsTaken: opt(num),
  cookedInstead: opt(shape({ recipeId: opt(str), title: str })),
  titleAtTheTime: opt(str),
})

const ROWS: Record<string, Check> = {
  recipes: shape({
    id: str, title: str, steps: list(str), sourceType: oneOf('url', 'picture', 'manual'),
    tags: shape({ dishType: opt(str), mainIngredient: opt(str), cuisine: opt(str), effort: opt(str), device: opt(str) }),
    image: opt(blob), servings: opt(num), totalTime: opt(num), sourceUrl: opt(str), storageNote: opt(str),
    roomTempDays: opt(num), statedNutrition: opt(obj), userNutrition: opt(obj),
  }),
  ingredientLines: shape({ id: str, recipeId: str, rawText: str, quantity: opt(num), unit: opt(str), itemText: opt(str), itemId: opt(str), matchConfidence: opt(num), note: opt(str), group: opt(str) }),
  items: shape({ id: str, name: str, aisle: str, synonyms: list(str) }),
  rotationSlots: shape({ id: str, weekday, recipeIds: list(str), nextIndex: num, servedOutOfTurn: opt(list(str)) }),
  dayProfiles: shape({ weekday, timeBudget: oneOf('quick', 'normal', 'slow') }),
  weekPlans: shape({ weekStart: date, days: list(day), proposal: opt(list(day)), closed: opt(bool), stage: opt(oneOf('upcoming', 'current', 'past')), reviewedOn: opt(date), noRecord: opt(bool) }),
  suggestionFeedback: shape({ id: str, weekStart: date, weekday, recipeId: str, outcome: str }),
  pantryItems: shape({ itemId: str, state: oneOf('in stock', 'out'), isStaple: bool, source: str, updatedAt: num }),
  pantryScans: shape({ id: str, scannedAt: num, photoCount: num, finds: list(shape({ itemId: str, confidence: num, confirmed: bool })) }),
  shoppingLists: shape({
    weekStart: date,
    lines: list(shape({ key: str, itemId: opt(str), text: opt(str), amounts: list(amount), recipeIds: list(str), checked: bool, origin: oneOf('auto', 'manual'), typed: opt(list(amount)) })),
    exportedAt: opt(num), removed: opt(record(list(str))), removedUntil: opt(record(date)), weeks: opt(num),
  }),
  settings: shape({
    id: oneOf(SETTINGS_ID), language: opt(oneOf('en', 'de')), planningDay: opt(weekday), suggestionsOn: opt(bool), onboardingDone: opt(bool),
    shopWeeks: opt(oneOf(1, 2, 3, 4)),
    fridgeDays: opt(oneOf(2, 3, 4)), leftoversIntroSeen: opt(bool), lastBackupAt: opt(num), rotationHintOff: opt(bool), aiOnSave: opt(bool),
    nutrition: opt(shape({ enabled: bool, checksOff: list(str), table: opt(oneOf('cofid', 'bls', 'usda')) })),
  }),
  linkOverrides: shape({ key: str, itemId: (v) => v === null || str(v), updatedAt: num }),
  cookedBatches: shape({ id: str, recipeId: opt(str), title: str, cookedOn: date, portionsCooked: num, weekStart: opt(date), weekday: opt(weekday) }),
  leftovers: shape({
    id: str, batchId: str, recipeId: opt(str), title: str, place: oneOf('fridge', 'freezer', 'kitchen'), portionsLeft: num,
    cookedOn: date, storedOn: date, thawedOn: opt(date), frozenOn: opt(date), eatBy: opt(date), guidanceEatBy: opt(date),
    eatByOrigin: oneOf('guidance', 'recipe', 'user'), freezerBestMonths: opt(num), closedAt: opt(num), closedBy: opt(oneOf('eaten', 'thrown')),
    loggedAs: opt(shape({ portions: num, place: str })),
  }),
}

// ---------- restore ----------

const damaged = (what: string) => new BackupError('damaged', what)

function decode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(decode)
  if (typeof v !== 'object' || v === null) return v
  const row = v as Row
  if (typeof row.$blob === 'string' && typeof row.type === 'string') {
    const bin = atob(row.$blob) // throws on bad base64
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new Blob([bytes], { type: row.type })
  }
  return Object.fromEntries(
    Object.entries(row).map(([k, x]) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw damaged(k)
      return [k, decode(x)]
    }),
  )
}

/** A link with a script scheme is dropped. Other text stays as the user typed it. */
function dropScriptUrl(recipe: Row) {
  try {
    if (['javascript:', 'data:', 'vbscript:'].includes(new URL(recipe.sourceUrl as string).protocol)) delete recipe.sourceUrl
  } catch {
    /* not an absolute URL: it cannot run anything */
  }
}

function checkTable(table: Table, rows: unknown): Row[] {
  if (!Array.isArray(rows)) throw damaged(table.name)
  const key = table.schema.primKey.keyPath as string
  const unique = [key, ...table.schema.indexes.filter((i) => i.unique).map((i) => i.keyPath as string)]
  const seen = unique.map(() => new Set<unknown>())
  return rows.map((raw) => {
    const row = decode(raw) as Row
    if (!obj(row) || !(str(row[key]) || num(row[key])) || (Object.hasOwn(ROWS, table.name) && !ROWS[table.name](row))) throw damaged(table.name)
    unique.forEach((field, i) => {
      if (row[field] === undefined) return
      if (seen[i].has(row[field])) throw damaged(`${table.name}: duplicate ${field}`)
      seen[i].add(row[field])
    })
    return row
  })
}

/** Read and check a backup file. Does not write. Throws BackupError. */
export async function readBackup(file: Blob, db: MealRotationDB = appDb): Promise<Backup> {
  if (file.size > MAX_BACKUP_BYTES) throw new BackupError('tooLarge')
  let data: Row
  try {
    data = JSON.parse(await file.text()) as Row
  } catch {
    throw new BackupError('notBackup')
  }
  if (!obj(data) || data.format !== BACKUP_FORMAT) throw new BackupError('notBackup')
  await db.open()
  const { version, schemaVersion } = data
  if (!Number.isInteger(version) || !Number.isInteger(schemaVersion) || (version as number) < 1 || (schemaVersion as number) < 1) throw damaged('version')
  if ((version as number) > BACKUP_VERSION || (schemaVersion as number) > db.verno) throw new BackupError('newer')
  const older = (schemaVersion as number) < db.verno
  if (typeof data.date !== 'string' || Number.isNaN(Date.parse(data.date))) throw damaged('date')
  if (!obj(data.tables)) throw damaged('tables')
  const source = data.tables as Row
  const names = db.tables.map((t) => t.name)
  if (Object.keys(source).some((n) => !names.includes(n))) throw damaged('unknown table')
  const tables: Record<string, Row[]> = {}
  try {
    for (const table of db.tables) {
      // Only an older schema may lack a table (it did not exist yet).
      const rows = Object.hasOwn(source, table.name) ? source[table.name] : older && table.name !== 'recipes' ? [] : undefined
      tables[table.name] = checkTable(table, rows)
    }
  } catch (e) {
    throw e instanceof BackupError ? e : damaged(String(e))
  }
  tables.recipes.forEach(dropScriptUrl)
  if ((schemaVersion as number) < 5) tables.weekPlans.forEach((p) => setWeekStage(p as unknown as WeekPlan))
  return { date: data.date, recipeCount: tables.recipes.length, tables }
}

/** Replace all data with the backup, in one transaction: any failure keeps the old data. */
export async function restoreBackup(backup: Backup, db: MealRotationDB = appDb): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear()
      await table.bulkAdd(backup.tables[table.name])
    }
    // The file that was just restored is the last backup of this data.
    await db.settings.update(SETTINGS_ID, { lastBackupAt: Date.parse(backup.date) })
  })
}
