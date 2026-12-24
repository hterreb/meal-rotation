// Saturday evening, half-used week (audit N7, N13, N43, N60): free past days, unticked past dinners, free days ahead.
import { dayCard, expect, STAPLES, test, toast } from './fixtures'

/** Saturday 19 December: Monday, Wednesday, Friday are past and free; Tuesday and Thursday past, never ticked. */
const SATURDAY = new Date('2026-12-19T19:00:00+01:00')

const SEED = {
  recipes: [
    { title: 'Fish tacos', time: 25, effort: 'quick' as const, days: [2] },
    { title: 'Lemon chicken', time: 105, effort: 'slow' as const, days: [4] },
    { title: 'Bean burritos', time: 30, effort: 'quick' as const },
    { title: 'Chickpea dal', time: 30, effort: 'quick' as const },
    { title: 'Spinach lasagne', time: 60, effort: 'slow' as const },
  ],
  pantry: STAPLES,
}

test('a half-used week on Saturday evening', async ({ page, context, openSeeded }) => {
  await context.clock.setFixedTime(SATURDAY)
  await openSeeded(SEED)
  await expect(dayCard(page, 'Thursday', 'Lemon chicken, 1 h 45 min')).toBeVisible()

  // Past free days are quiet: no prompt, no suggestion.
  for (const day of ['Monday', 'Wednesday', 'Friday']) {
    await expect(dayCard(page, day, 'Free day')).toHaveText('')
    await expect(page.getByRole('button', { name: new RegExp(`^Plan .* on ${day}$`) })).toHaveCount(0)
  }
  await expect(page.getByRole('button', { name: /^Plan .* on Saturday$/ })).toBeVisible()

  // Fill my week fills the weekend only, then has nothing left to do.
  await page.getByRole('button', { name: 'Fill my week' }).click()
  await expect(toast(page, 'Filled 2 free days')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fill my week' })).toHaveCount(0)
  await expect(dayCard(page, 'Monday', 'Free day')).toHaveText('')

  // A past day can still be corrected by hand.
  await page.getByRole('button', { name: 'Menu for Lemon chicken' }).click()
  await page.getByRole('button', { name: 'Something else…' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})
