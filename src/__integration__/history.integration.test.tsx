// History: a past week can be corrected (tick, Something else, Undo), is read-only outside the 4-week window, and a recipe shows its dates.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db'
import type { PlannedDay, WeekPlan } from '../db/types'
import { PastWeekView, RecipeHistory, WeekReviewCard, WeeksOverview } from '../features/history'
import { formatDate } from '../i18n'
import { addDays } from '../domain/rotation'

const recipes = new Map([
  ['r1', { id: 'r1', title: 'Lasagne', steps: [], sourceType: 'manual' as const, tags: {} }],
  ['r2', { id: 'r2', title: 'Omelette', steps: [], sourceType: 'manual' as const, tags: {} }],
])
const past = (weekStart: string, days: PlannedDay[]): WeekPlan => ({ weekStart, days, stage: 'past', closed: true })

beforeEach(async () => {
  await Promise.all([db.recipes, db.weekPlans, db.rotationSlots, db.cookedBatches].map((t) => t.clear()))
  await db.recipes.bulkPut([...recipes.values()])
  await db.rotationSlots.put({ id: 'slot-1', weekday: 1, recipeIds: ['r1'], nextIndex: 0 })
})

function Harness({ weekStart, onToast }: { weekStart: string; onToast: (t: string, undo?: () => void) => void }) {
  const plan = useLiveQuery(() => db.weekPlans.get(weekStart), [weekStart])
  if (!plan) return null
  return <PastWeekView week={{ weekStart, stage: 'past', plan }} todayKey="2026-12-16" locale="en-GB" recipes={recipes} leftovers={new Map()} batches={[]} onOpenRecipe={() => {}} onToast={onToast} />
}
const statusOf = async (ws: string) => (await db.weekPlans.get(ws))!.days[0]

describe('past week', () => {
  it('toggles the tick, and Undo restores the previous outcome', async () => {
    await db.weekPlans.put(past('2026-12-07', [{ weekday: 1, recipeId: 'r1', status: 'planned' }]))
    const onToast = vi.fn()
    const user = userEvent.setup()
    render(<Harness weekStart="2026-12-07" onToast={onToast} />)
    const tick = await screen.findByRole('button', { name: 'Cooked, Lasagne' })
    expect(tick.getAttribute('aria-pressed')).toBe('true') // planned and over: assumed cooked
    await user.click(tick)
    await waitFor(async () => expect((await statusOf('2026-12-07')).status).toBe('notCooked'))
    await user.click(screen.getByRole('button', { name: 'Cooked, Lasagne' }))
    await waitFor(async () => expect((await statusOf('2026-12-07')).status).toBe('cooked'))
    expect(onToast).toHaveBeenLastCalledWith('Marked as cooked.', expect.any(Function))
    expect((await screen.findByRole('button', { name: 'Cooked, Lasagne' })).getAttribute('aria-pressed')).toBe('true')

    await user.click(screen.getByRole('button', { name: 'Cooked, Lasagne' }))
    await waitFor(async () => expect((await statusOf('2026-12-07')).status).toBe('notCooked'))
    expect(await screen.findByText('Not cooked')).toBeTruthy()

    onToast.mock.lastCall![1]()
    await waitFor(async () => expect((await statusOf('2026-12-07')).status).toBe('cooked'))
  })

  it('Something else strikes the plan and shows Instead; Undo brings the plan back', async () => {
    await db.weekPlans.put(past('2026-12-07', [{ weekday: 1, recipeId: 'r1', status: 'planned' }]))
    const onToast = vi.fn()
    const user = userEvent.setup()
    render(<Harness weekStart="2026-12-07" onToast={onToast} />)

    await user.click(await screen.findByRole('button', { name: 'Day options, Lasagne' }))
    await user.click(await screen.findByRole('button', { name: 'Something else…' }))
    await user.click(await screen.findByRole('button', { name: 'Omelette' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Instead: Omelette')).toBeTruthy()
    const day = await statusOf('2026-12-07')
    expect(day.status).toBe('other')
    expect(day.cookedInstead).toEqual({ recipeId: 'r2', title: 'Omelette' })
    expect(onToast).toHaveBeenLastCalledWith('Marked: instead, Omelette.', expect.any(Function))

    onToast.mock.lastCall![1]()
    await waitFor(async () => expect((await statusOf('2026-12-07')).status).toBe('planned'))
    await waitFor(() => expect(screen.queryByText('Instead: Omelette')).toBeNull())
  })

  it('is read-only after the 4-week window and shows No record for an unopened week', async () => {
    await db.weekPlans.put(past('2026-11-02', [{ weekday: 1, recipeId: 'r1', status: 'cooked' }]))
    const { unmount } = render(<Harness weekStart="2026-11-02" onToast={() => {}} />)
    expect(await screen.findByText('Lasagne')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Cooked, Lasagne/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Day options/ })).toBeNull()
    unmount()
    render(<PastWeekView week={{ weekStart: '2026-11-23', stage: 'past', noRecord: true, plan: { weekStart: '2026-11-23', days: [] } }} todayKey="2026-12-16" locale="en-GB" recipes={recipes} leftovers={new Map()} batches={[]} onOpenRecipe={() => {}} onToast={() => {}} />)
    expect(screen.getByText('No record')).toBeTruthy()
  })

  it('shows a db error as a toast', async () => {
    const plan = past('2026-12-07', [{ weekday: 1, recipeId: 'r1', status: 'planned' }]) // not stored: setDayOutcome throws
    const onToast = vi.fn()
    const user = userEvent.setup()
    render(<PastWeekView week={{ weekStart: '2026-12-07', stage: 'past', plan }} todayKey="2026-12-16" locale="en-GB" recipes={recipes} leftovers={new Map()} batches={[]} onOpenRecipe={() => {}} onToast={onToast} />)
    await user.click(await screen.findByRole('button', { name: 'Cooked, Lasagne' }))
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('That did not save. Try again.'))
  })
})

describe('the weekly question', () => {
  // the fixed clock of setup.ts is Wednesday 16 December 2026
  const today = '2026-12-16'
  const weekStart = '2026-12-07'
  const days: PlannedDay[] = [
    { weekday: 6, recipeId: 'r2', status: 'planned' },
    { weekday: 7, recipeId: 'r1', status: 'planned' },
    { weekday: 1, leftoverId: 'lo', portionsPlanned: 1, status: 'planned' },
  ]

  it('counts cooked dinners and open leftovers; "Change or add leftovers" answers it, and a past day logs leftovers on its date', async () => {
    await Promise.all([db.leftovers.clear(), db.cookedBatches.clear()])
    await db.weekPlans.put(past(weekStart, days))
    const onFix = vi.fn()
    const user = userEvent.setup()
    const card = render(<WeekReviewCard week={{ weekStart, stage: 'past', plan: past(weekStart, days) }} onFix={onFix} onToast={() => {}} />)
    expect(screen.getByText('2 dinners cooked. Anything left over?')).toBeTruthy()
    expect(screen.getByText('1 leftover dinner is still open. Tick it if you ate it.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Change or add leftovers' }))
    await waitFor(() => expect(onFix).toHaveBeenCalled())
    expect((await db.weekPlans.get(weekStart))!.reviewedOn).toBe(today)
    card.unmount()

    render(<PastWeekView week={{ weekStart, stage: 'past', plan: past(weekStart, days) }} todayKey={today} locale="en-GB" recipes={recipes} leftovers={new Map()} batches={[]} onOpenRecipe={() => {}} onToast={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Any left over? Lasagne' }))
    await user.click(screen.getByRole('button', { name: 'One portion more' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect(await db.cookedBatches.toArray()).toMatchObject([{ recipeId: 'r1', cookedOn: addDays(weekStart, 6), weekStart, weekday: 7 }]))
    expect(await db.leftovers.toArray()).toMatchObject([{ place: 'fridge', portionsLeft: 1, cookedOn: addDays(weekStart, 6) }])
  })
})

describe('recipe history', () => {
  it('says how often and when, assumed days and Also cooked included', async () => {
    await db.weekPlans.bulkPut([
      past('2026-12-07', [{ weekday: 2, recipeId: 'r1', status: 'cooked' }, { weekday: 4, recipeId: 'r1', status: 'planned' }]),
      past('2026-11-30', [{ weekday: 1, recipeId: 'r1', status: 'cooked' }]),
    ])
    await db.cookedBatches.put({ id: 'b1', recipeId: 'r1', title: 'Lasagne', cookedOn: '2026-12-12', portionsCooked: 4 })
    render(<RecipeHistory recipeId="r1" />)
    // Newest first: Sat 12 Dec extra batch is newest. Cooked = 3 days (Thu 10 Dec was only planned) + 1 batch.
    expect(await screen.findByText(`Cooked 4 times. Last: ${formatDate('en', '2026-12-12')}.`)).toBeTruthy()
    expect(screen.queryByText('Planned')).toBeNull()
    expect(screen.getByText('Also cooked')).toBeTruthy()
  })

  it('shows the first-week copy when no week has ended yet', async () => {
    render(<RecipeHistory recipeId="r2" />)
    expect(await screen.findByText('Your first week will show up here when it ends.')).toBeTruthy()
    expect(screen.queryByText('Not cooked yet.')).toBeNull()
  })

  it('keeps Not cooked yet when other weeks exist', async () => {
    await db.weekPlans.put(past('2026-12-07', [{ weekday: 1, recipeId: 'r1', status: 'cooked' }]))
    render(<RecipeHistory recipeId="r2" />)
    expect(await screen.findByText('Not cooked yet.')).toBeTruthy()
  })
})

describe('weeks overview', () => {
  it('shows the first-week copy where past weeks would be', async () => {
    const cur = { weekStart: '2026-12-14', stage: 'current' as const, plan: { weekStart: '2026-12-14', days: [], stage: 'current' as const } }
    render(<WeeksOverview weeks={[cur]} currentWeekStart="2026-12-14" todayKey="2026-12-16" locale="en-GB" recipes={recipes} leftovers={new Map()} onOpenWeek={() => {}} onClose={() => {}} />)
    expect(await screen.findByText('Your first week will show up here when it ends.')).toBeTruthy()
  })
})
