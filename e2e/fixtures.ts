// Shared test fixtures for the end-to-end suite (summary: fixed clock, mocked /api/* and Bring!, Turnstile stub,
// IndexedDB seeding and a mouse-drag helper). Every spec imports `test` and `expect` from here.
import { test as base, expect, type Locator, type Page, type Route } from '@playwright/test'

export { expect }

/** A Wednesday, so the week proposal for Saturday and Sunday ("Next week") never shows up. */
export const NOW = new Date('2026-12-16T10:00:00+01:00')

// ---------------------------------------------------------------- API mock

export const IMPORTED_RECIPE = {
  title: 'Mocked Pad Thai',
  servings: 2,
  ingredients: ['200 g rice noodles', '2 eggs', '1 lime', '3 tbsp fish sauce'],
  steps: ['Soak the noodles.', 'Stir fry everything.'],
  totalTime: 25,
  tags: { dishType: 'Noodles', cuisine: 'Thai', effort: 'quick' },
}

export const BRING_DEEPLINK =
  'https://api.getbring.com/rest/bringrecipes/deeplink?url=https%3A%2F%2Fmeal.example.test%2Fbring%2Fe2e.sig&source=web&baseQuantity=1&requestedQuantity=1'

export interface ApiCall {
  path: string
  headers: Record<string, string>
  /** Parsed JSON body, or the raw text for multipart uploads. */
  body: unknown
}

type Reply = { status?: number; json: unknown }
type Handler = Reply | ((call: ApiCall) => Reply)

export class ApiMock {
  calls: ApiCall[] = []
  offline = false
  private handlers = new Map<string, Handler>()

  constructor() {
    this.set('/api/import/url', { json: { recipe: IMPORTED_RECIPE } })
    this.set('/api/import/picture', { json: { recipe: IMPORTED_RECIPE, lowConfidence: [] } })
    this.set('/api/tags', { json: { tags: { dishType: 'Pasta', effort: 'normal' } } })
    this.set('/api/link', { json: { links: [] } })
    this.set('/api/scan', {
      json: {
        finds: [
          { itemId: 'butter', confidence: 0.95 },
          { itemId: 'egg', confidence: 0.9 },
          { itemId: 'lime', confidence: 0.4 },
        ],
      },
    })
    this.set('/api/bring', { json: { pageUrl: 'https://meal.example.test/bring/e2e.sig', deeplink: BRING_DEEPLINK } })
  }

  /** Replace the answer of one endpoint. */
  set(path: string, handler: Handler) {
    this.handlers.set(path, handler)
  }

  callsTo(path: string) {
    return this.calls.filter((c) => c.path === path)
  }

  async handle(route: Route) {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (this.offline) return route.abort('internetdisconnected')
    let body: unknown = req.postData() ?? undefined
    try {
      body = req.postDataJSON()
    } catch {
      /* multipart upload: keep the raw text */
    }
    const call: ApiCall = { path, headers: req.headers(), body }
    this.calls.push(call)
    const h = this.handlers.get(path)
    // Fail loudly: an endpoint nobody mocked must not look like a working backend.
    if (!h) return route.fulfill({ status: 404, json: { error: 'bad_request', note: `e2e: no mock for ${path}` } })
    const reply = typeof h === 'function' ? h(call) : h
    return route.fulfill({ status: reply.status ?? 200, json: reply.json })
  }
}

// ---------------------------------------------------------------- seed data

export interface SeedRecipe {
  title: string
  /** Total minutes. */
  time?: number
  effort?: 'quick' | 'normal' | 'slow'
  servings?: number
  /** [raw text, catalog item id, quantity, unit] */
  lines?: [string, string?, number?, string?][]
  /** ISO weekdays (1 = Monday) whose rotation holds this recipe. */
  days?: number[]
  /** Link the recipe was imported from. */
  sourceUrl?: string
}

export interface Seed {
  recipes?: SeedRecipe[]
  /** Pantry rows: catalog item id and state. */
  pantry?: [string, 'in stock' | 'out'][]
  suggestionsOn?: boolean
  language?: 'en' | 'de'
}

export const STAPLES: Seed['pantry'] = [
  ['salt', 'in stock'],
  ['olive_oil', 'in stock'],
  ['pasta', 'in stock'],
  ['rice', 'in stock'],
  ['flour', 'in stock'],
]

/** Mon lasagne, Tue tacos, Thu chicken; Burritos and Dal only live in the tray. Wed, Fri, Sat, Sun are free. */
export const BOARD_SEED: Seed = {
  recipes: [
    { title: 'Spinach lasagne', time: 60, effort: 'slow', servings: 4, days: [1], lines: [['300 g spinach', 'spinach', 300, 'g'], ['50 g parmesan', 'parmesan', 50, 'g'], ['2 tbsp olive oil', 'olive_oil', 2, 'tbsp'], ['salt', 'salt']] },
    { title: 'Fish tacos', time: 25, effort: 'quick', servings: 4, days: [2], lines: [['2 limes', 'lime', 2], ['200 g tomatoes', 'tomato', 200, 'g'], ['1 tbsp olive oil', 'olive_oil', 1, 'tbsp']] },
    { title: 'Lemon chicken', time: 45, effort: 'normal', servings: 4, days: [4], lines: [['4 chicken thighs', 'chicken_thigh', 4]] },
    { title: 'Bean burritos', time: 30, effort: 'quick', servings: 4, lines: [['rice', 'rice']] },
    { title: 'Chickpea dal', time: 30, effort: 'quick', servings: 4, lines: [['onion', 'onion', 1]] },
  ],
  pantry: STAPLES,
  suggestionsOn: false,
}

async function seedStorage(page: Page, seed: Seed) {
  const data = {
    recipes: (seed.recipes ?? []).map((r, i) => ({ ...r, id: `r${i + 1}` })),
    pantry: seed.pantry ?? [],
    suggestionsOn: seed.suggestionsOn ?? true,
    language: seed.language,
  }
  await page.evaluate(async (d) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('meal-rotation')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    const stores = ['recipes', 'ingredientLines', 'rotationSlots', 'pantryItems', 'weekPlans', 'suggestionFeedback', 'shoppingLists', 'settings']
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(stores, 'readwrite')
      for (const s of stores) tx.objectStore(s).clear()
      const slots = new Map<number, string[]>()
      for (const r of d.recipes) {
        tx.objectStore('recipes').put({ id: r.id, title: r.title, steps: [], totalTime: r.time, servings: r.servings, sourceType: 'manual', sourceUrl: r.sourceUrl, tags: r.effort ? { effort: r.effort } : {} })
        ;(r.lines ?? []).forEach((l, j) => {
          const [rawText, itemId, quantity, unit] = l
          tx.objectStore('ingredientLines').put({ id: `${r.id}-${String(j).padStart(3, '0')}`, recipeId: r.id, rawText, itemText: rawText, itemId, quantity, unit, matchConfidence: itemId ? 1 : undefined })
        })
        for (const w of r.days ?? []) slots.set(w, [...(slots.get(w) ?? []), r.id])
      }
      for (const [weekday, recipeIds] of slots) tx.objectStore('rotationSlots').put({ id: `slot-${weekday}`, weekday, recipeIds, nextIndex: 0 })
      for (const [itemId, state] of d.pantry) tx.objectStore('pantryItems').put({ itemId, state, isStaple: true, source: 'staple', updatedAt: 1 })
      tx.objectStore('settings').put({ id: 'app', language: d.language, planningDay: 6, suggestionsOn: d.suggestionsOn, onboardingDone: true, aiOnSave: true })
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  }, data)
}

// ---------------------------------------------------------------- fixtures

interface Fixtures {
  api: ApiMock
  /** Open the app with onboarding done and the given data; resolves when the tab bar shows. */
  openSeeded: (seed?: Seed) => Promise<void>
}

const TURNSTILE_STUB = `window.turnstile = {
  render(_el, opts) { setTimeout(() => opts.callback('e2e-token'), 0); return 'e2e-widget' },
  execute() {}, reset() {}, remove() {},
}`

export const test = base.extend<Fixtures>({
  api: async ({}, use) => use(new ApiMock()),

  page: async ({ page, context, baseURL, api }, use) => {
    await context.clock.setFixedTime(NOW)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL })
    await page.addInitScript(TURNSTILE_STUB)
    await page.route((url) => url.pathname.startsWith('/api/'), (route) => api.handle(route))
    // Bring! is an external site: answer the deeplink so the navigation ends somewhere harmless.
    await page.route('https://api.getbring.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Bring! mock</h1>' }))
    await use(page)
  },

  openSeeded: async ({ page }, use) => {
    await use(async (seed = BOARD_SEED) => {
      await page.goto('/')
      // Chromium shares one clipboard across a worker's tests: a link left there turns "From a link" into "From this link".
      await page.evaluate(() => navigator.clipboard.writeText(''))
      await page.waitForFunction(async () => (await indexedDB.databases()).some((d) => d.name === 'meal-rotation'))
      await page.getByRole('heading', { level: 1 }).first().waitFor()
      await seedStorage(page, seed)
      await page.reload()
      await expect(page.getByRole('navigation')).toBeVisible()
    })
  },
})

// ---------------------------------------------------------------- helpers

async function centre(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error('element has no box (hidden or detached)')
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

/**
 * Mouse drag with real pointer events. The target is looked up after the card is lifted
 * because lifting collapses the tray and reveals the drop zone.
 * With `drop: false` the button stays down; the caller releases it with `page.mouse.up()`.
 */
export async function dragWithMouse(page: Page, source: Locator, target: Locator | (() => Locator), opts: { drop?: boolean } = {}) {
  const s = await centre(source)
  await page.mouse.move(s.x, s.y)
  await page.mouse.down()
  await page.mouse.move(s.x + 6, s.y - 6, { steps: 3 })
  await page.mouse.move(s.x + 12, s.y - 12, { steps: 3 })
  const t = typeof target === 'function' ? target() : target
  await expect(t).toBeVisible()
  let c = await centre(t)
  await page.mouse.move(c.x, c.y, { steps: 15 })
  // A target near the bottom edge starts dnd-kit's auto-scroll; follow the target until the page stops moving.
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100)
    const n = await centre(t)
    if (Math.abs(n.x - c.x) < 1 && Math.abs(n.y - c.y) < 1) break
    c = n
    await page.mouse.move(c.x, c.y, { steps: 3 })
  }
  if (opts.drop !== false) {
    await page.mouse.up()
    // dnd-kit stops every click on the document until 50 ms after the drop (a timer that runs late on a busy machine),
    // so an Undo click right after the toast shows can be swallowed. Wait until a click reaches the window again.
    await page.waitForFunction(() => {
      let through = false
      const mark = () => (through = true)
      window.addEventListener('click', mark)
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      window.removeEventListener('click', mark)
      return through
    })
  }
}

/** The toast that carries the Undo button (the dnd-kit live region is also role=status, so filter by text). */
export const toast = (page: Page, text: string | RegExp) =>
  page.getByRole('status').filter({ hasText: text }).filter({ has: page.getByRole('button', { name: /^Undo/ }) })

export const dayCard = (page: Page, weekday: string, rest: string | RegExp = '') =>
  page.getByRole('group', { name: typeof rest === 'string' ? new RegExp(`^${weekday}\\b.*${rest}`) : rest })

/** 1x1 PNG, enough for a photo upload. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/** A card in the favourites tray (its accessible name starts with the title; the "Menu for ..." button does not). */
export const trayCard = (page: Page, title: string) =>
  page.getByRole('region', { name: 'Favourites' }).getByRole('button', { name: new RegExp(`^${title}`) })
