import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BackupError, createBackup, MAX_BACKUP_BYTES, readBackup, restoreBackup, type BackupProblem } from './backup'
import { MealRotationDB } from './db'
import { DEFAULT_SETTINGS } from './types'

const PICTURE = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 31) % 256) // every byte value, more than one base64 chunk
const NOW = new Date('2026-12-24T12:00:00Z')

/** One row (or more) for every table. A new table without rows here fails the round trip test. */
const rows = (): Record<string, object[]> => ({
  recipes: [
    { id: 'r1', title: 'Dal – Linsen “rot” 🍲', steps: ['Cook.'], sourceType: 'url', sourceUrl: 'https://example.test/dal', tags: { effort: 'quick' }, image: new Blob([PICTURE], { type: 'image/webp' }), servings: 4, containsCookedRice: true, userNutrition: { fat: 3 } },
    { id: 'r2', title: 'Toast', steps: [], sourceType: 'manual', tags: {} },
  ],
  ingredientLines: [{ id: 'l1', recipeId: 'r1', rawText: '200 g lentils', quantity: 200, unit: 'g', itemId: 'lentil', matchConfidence: 0.9 }],
  items: [{ id: 'lentil', name: 'Lentils', aisle: 'dry', synonyms: [] }],
  rotationSlots: [{ id: 's1', weekday: 1, recipeIds: ['r1'], nextIndex: 0, servedOutOfTurn: ['r2'] }],
  dayProfiles: [{ weekday: 1, timeBudget: 'slow' }],
  weekPlans: [{ weekStart: '2026-12-21', stage: 'current', days: [{ weekday: 1, recipeId: 'r1', status: 'other', cookedInstead: { title: 'Pizza' } }], proposal: [] }],
  suggestionFeedback: [{ id: 'f1', weekStart: '2026-12-21', weekday: 2, recipeId: 'r2', outcome: 'dismissed' }],
  pantryItems: [{ itemId: 'salt', state: 'in stock', isStaple: true, source: 'staple', updatedAt: 1 }],
  pantryScans: [{ id: 'p1', scannedAt: 2, photoCount: 1, finds: [{ itemId: 'egg', confidence: 0.5, confirmed: false }] }],
  shoppingLists: [{ weekStart: '2026-12-21', weeks: 2, removed: { 'raw:x y': ['r1'] }, removedUntil: { 'raw:x y': '2027-01-04' }, lines: [{ key: 'salt', itemId: 'salt', amounts: [{}], recipeIds: ['r1'], checked: true, origin: 'auto' }, { key: 'egg', itemId: 'egg', amounts: [{ quantity: 8 }], typed: [{ quantity: 6 }], recipeIds: ['r1'], checked: false, origin: 'manual' }] }],
  settings: [{ ...DEFAULT_SETTINGS, id: 'app', onboardingDone: true, language: 'de' }],
  linkOverrides: [{ key: 'brühe', itemId: null, updatedAt: 3 }],
  cookedBatches: [{ id: 'b1', recipeId: 'r1', title: 'Dal', cookedOn: '2026-12-21', portionsCooked: 4, weekStart: '2026-12-21', weekday: 1 }],
  leftovers: [{ id: 'o1', batchId: 'b1', title: 'Dal', place: 'fridge', portionsLeft: 2, cookedOn: '2026-12-21', storedOn: '2026-12-21', eatBy: '2026-12-24', eatByOrigin: 'guidance' }],
})

let db: MealRotationDB
let n = 0
beforeEach(async () => {
  db = new MealRotationDB(`backup-test-${n++}`)
  await db.open()
  for (const [name, r] of Object.entries(rows())) await db.table(name).bulkAdd(r)
})
afterEach(() => db.delete())

/** Every table, with Blobs as type and bytes, so toEqual compares them. */
async function snapshot() {
  const out: Record<string, unknown[]> = {}
  for (const t of db.tables) {
    out[t.name] = await Promise.all(
      (await t.toArray()).map(async (row) => (row.image instanceof Blob ? { ...row, image: [row.image.type, [...new Uint8Array(await row.image.arrayBuffer())]] } : row)),
    )
  }
  return out
}
const clearAll = () => Promise.all(db.tables.map((t) => t.clear()))

type Json = { format: string; version: number; schemaVersion: number; date: string; tables: Record<string, Record<string, unknown>[]> }
const asJson = async (): Promise<Json> => JSON.parse(await (await createBackup(NOW, db)).text())
const asFile = (data: unknown) => new Blob([typeof data === 'string' ? data : JSON.stringify(data)])

async function rejects(data: unknown, problem: BackupProblem) {
  const before = await snapshot()
  const error = await readBackup(asFile(data), db).then(() => null, (e: unknown) => e)
  expect(error).toBeInstanceOf(BackupError)
  expect((error as BackupError).problem).toBe(problem)
  expect(await snapshot()).toEqual(before)
}

describe('backup', () => {
  it('round-trips every table, pictures byte for byte', async () => {
    expect(Object.keys(rows()).sort()).toEqual(db.tables.map((t) => t.name).sort())
    const before = await snapshot()
    const file = await createBackup(NOW, db)
    expect(file.name).toBe('meal-chaser-backup-2026-12-24.json')
    await clearAll()
    await db.recipes.add({ id: 'new', title: 'Added later', steps: [], sourceType: 'manual', tags: {} })

    const backup = await readBackup(file, db)
    expect(backup).toMatchObject({ date: NOW.toISOString(), recipeCount: 2 })
    await restoreBackup(backup, db)

    before.settings = [{ ...(before.settings[0] as object), lastBackupAt: NOW.getTime() }]
    expect(await snapshot()).toEqual(before)
  })

  it('keeps the old data when a write fails in the middle', async () => {
    const backup = await readBackup(await createBackup(NOW, db), db)
    const last = db.tables.at(-1)!.name
    backup.tables[last] = [backup.tables[last][0], backup.tables[last][0]] // the second add fails after the other tables were written
    for (const name of Object.keys(backup.tables)) if (name !== last) backup.tables[name] = []
    const before = await snapshot()
    await expect(restoreBackup(backup, db)).rejects.toThrow()
    expect(await snapshot()).toEqual(before)
  })

  it('rejects foreign, corrupt, newer and oversized files', async () => {
    const good = await asJson()
    await rejects('not json', 'notBackup')
    await rejects(JSON.stringify(good).slice(0, -20), 'notBackup')
    await rejects({ some: 'other app' }, 'notBackup')
    await rejects([1], 'notBackup')
    await rejects({ ...good, schemaVersion: db.verno + 1 }, 'newer')
    await rejects({ ...good, version: 2 }, 'newer')
    await rejects({ ...good, date: 'yesterday' }, 'damaged')
    await expect(readBackup({ size: MAX_BACKUP_BYTES + 1 } as Blob, db)).rejects.toMatchObject({ problem: 'tooLarge' })
  })

  it('rejects rows that would break a key or crash the app', async () => {
    const damage: ((d: Json) => void)[] = [
      (d) => delete d.tables.leftovers,
      (d) => (d.tables.evil = []),
      (d) => delete d.tables.recipes[0].id,
      (d) => (d.tables.recipes[0].steps = 'Cook.'),
      (d) => (d.tables.recipes[0].image = { $blob: '%%%', type: 'image/png' }),
      (d) => (d.tables.recipes[0].image = 'https://example.test/x.png'),
      (d) => (d.tables.weekPlans[0].weekStart = 'next week'),
      (d) => (d.tables.weekPlans[0].days = [null]),
      (d) => d.tables.rotationSlots.push({ ...d.tables.rotationSlots[0], id: 's2' }), // weekday is unique
      (d) => d.tables.recipes.push(d.tables.recipes[1]),
      (d) => (d.tables.settings[0].fridgeDays = 9),
      (d) => (d.tables.settings[0].shopWeeks = 5),
      (d) => (d.tables.shoppingLists[0].lines = {}),
    ]
    for (const change of damage) {
      const data = await asJson()
      change(data)
      await rejects(data, 'damaged')
    }
  })

  it('does not let the file pollute prototypes or plant a script link', async () => {
    const text = JSON.stringify(await asJson())
    await rejects(text.replace('"effort":"quick"', '"__proto__":{"polluted":true}'), 'damaged')
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()

    for (const url of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x']) {
      const data = await asJson()
      data.tables.recipes[0].sourceUrl = url
      expect((await readBackup(asFile(data), db)).tables.recipes[0].sourceUrl).toBeUndefined()
    }
    const data = await asJson()
    data.tables.recipes[0].sourceUrl = 'example.test/dal' // typed without a scheme: kept
    expect((await readBackup(asFile(data), db)).tables.recipes[0].sourceUrl).toBe('example.test/dal')
  })

  it('accepts null where JSON wrote a NaN in an optional field', async () => {
    await db.ingredientLines.update('l1', { quantity: NaN })
    const backup = await readBackup(await createBackup(NOW, db), db)
    expect('quantity' in backup.tables.ingredientLines[0]).toBe(false)
  })

  it('brings an older schema up to date', async () => {
    const data = await asJson()
    data.schemaVersion = 3
    delete data.tables.cookedBatches
    delete data.tables.leftovers
    data.tables.weekPlans = [
      { weekStart: '2026-12-07', days: [], closed: true },
      { weekStart: '2026-12-14', days: [], proposal: [] },
      { weekStart: '2026-12-21', days: [] },
    ]
    await restoreBackup(await readBackup(asFile(data), db), db)
    expect((await db.weekPlans.toArray()).map((p) => p.stage)).toEqual(['past', 'current', 'upcoming'])
    expect(await db.leftovers.count()).toBe(0)
  })
})
