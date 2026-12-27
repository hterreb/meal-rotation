// Helpers shared by the client integration tests: seed the real Dexie DB, render the real <App/>, mock only the network.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { App } from '../App'
import { db } from '../db/db'
import { parseIngredientLine } from '../domain/ingredients'
import { DEFAULT_SETTINGS, SETTINGS_ID } from '../db/types'
import type { Weekday } from '../db/types'

export interface SeedRecipe {
  title: string
  time?: number
  effort?: 'quick' | 'normal' | 'slow'
  servings?: number
  /** [raw text, catalog item id, quantity, unit] */
  lines?: [string, string?, number?, string?][]
  /** Weekdays (1 = Monday) whose rotation serves this recipe. */
  days?: Weekday[]
}
export interface Seed {
  recipes?: SeedRecipe[]
  pantry?: [string, 'in stock' | 'out'][]
  suggestionsOn?: boolean
  language?: 'en' | 'de'
  onboardingDone?: boolean
}

export const STAPLES: NonNullable<Seed['pantry']> = [['salt', 'in stock'], ['olive_oil', 'in stock'], ['pasta', 'in stock'], ['rice', 'in stock'], ['flour', 'in stock']]

/** Mon lasagne, Tue tacos, Thu chicken; Wed, Fri, Sat, Sun free. */
export const BOARD: Seed = {
  recipes: [
    { title: 'Spinach lasagne', time: 60, effort: 'slow', servings: 4, days: [1], lines: [['300 g spinach', 'spinach', 300, 'g'], ['50 g parmesan', 'parmesan', 50, 'g'], ['2 tbsp olive oil', 'olive_oil', 2, 'tbsp'], ['salt', 'salt']] },
    { title: 'Fish tacos', time: 25, effort: 'quick', servings: 4, days: [2], lines: [['2 limes', 'lime', 2], ['200 g tomatoes', 'tomato', 200, 'g'], ['1 tbsp olive oil', 'olive_oil', 1, 'tbsp']] },
    { title: 'Lemon chicken', time: 45, effort: 'normal', servings: 4, days: [4], lines: [['4 chicken thighs', 'chicken_thigh', 4]] },
  ],
  pantry: STAPLES,
  suggestionsOn: false,
}

export async function seed(s: Seed = BOARD): Promise<void> {
  const slots = new Map<number, string[]>()
  const recipes = s.recipes ?? []
  await db.transaction('rw', [db.recipes, db.ingredientLines, db.rotationSlots, db.pantryItems, db.settings, db.weekPlans, db.shoppingLists], async () => {
    // The previous test's app can still write a week or a list after the per-test clear: an empty week would then stay.
    await db.weekPlans.clear()
    await db.shoppingLists.clear()
    for (const [i, r] of recipes.entries()) {
      const id = `r${i + 1}`
      await db.recipes.put({ id, title: r.title, steps: [], totalTime: r.time, servings: r.servings, sourceType: 'manual', tags: r.effort ? { effort: r.effort } : {} })
      for (const [j, [rawText, itemId, quantity, unit]] of (r.lines ?? []).entries()) {
        await db.ingredientLines.put({ id: `${id}-${String(j).padStart(3, '0')}`, recipeId: id, rawText, itemText: parseIngredientLine(rawText).item, itemId, quantity, unit, matchConfidence: itemId ? 1 : undefined })
      }
      for (const d of r.days ?? []) slots.set(d, [...(slots.get(d) ?? []), id])
    }
    for (const [weekday, recipeIds] of slots) await db.rotationSlots.put({ id: `slot-${weekday}`, weekday: weekday as Weekday, recipeIds, nextIndex: 0 })
    for (const [itemId, state] of s.pantry ?? []) await db.pantryItems.put({ itemId, state, isStaple: true, source: 'staple', updatedAt: 1 })
    await db.settings.put({ ...DEFAULT_SETTINGS, id: SETTINGS_ID, language: s.language, planningDay: 6, suggestionsOn: s.suggestionsOn ?? false, aiOnSave: true, onboardingDone: s.onboardingDone ?? true })
  })
}

export function renderApp() {
  const user = userEvent.setup()
  const utils = render(<App />)
  return { user, ...utils }
}

// ---- network mock (the only thing that is faked besides the clock and location)

export interface ApiCall { path: string; headers: Record<string, string>; body: unknown }
type Handler = { status?: number; json: unknown } | ((call: ApiCall) => { status?: number; json: unknown })

export function mockApi(handlers: Record<string, Handler>) {
  const calls: ApiCall[] = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const path = new URL(url, 'http://localhost:3000').pathname
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]))
    let body: unknown = init?.body
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch { /* keep text */ } }
    const call: ApiCall = { path, headers, body }
    calls.push(call)
    const h = handlers[path]
    // Fail loudly: an endpoint nobody mocked must not look like a working backend.
    if (!h) return Response.json({ error: 'bad_request', note: `no mock for ${path}` }, { status: 404 })
    const r = typeof h === 'function' ? h(call) : h
    return Response.json(r.json, { status: r.status ?? 200 })
  })
  return { calls, to: (path: string) => calls.filter((c) => c.path === path) }
}

/** A tab of the bottom bar (a button with aria-current on the active one). */
export const tab = (name: string) => within(screen.getByRole('navigation')).getByRole('button', { name })

/** Click a tab once the app has finished loading. */
export async function goTab(user: ReturnType<typeof userEvent.setup>, name: string) {
  const nav = await screen.findByRole('navigation')
  await user.click(within(nav).getByRole('button', { name }))
}
