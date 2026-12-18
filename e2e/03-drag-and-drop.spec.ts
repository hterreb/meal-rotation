// Journey 3: drag and drop on the Week tab (spec section 4, drag table): mouse, keyboard, Skip zone, Undo, a miss.
import { BOARD_SEED, dayCard, dragWithMouse, expect, test, toast, trayCard } from './fixtures'

test.beforeEach(async ({ openSeeded, page }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
  await page.getByRole('button', { name: /^Favourites/, expanded: false }).click()
})

test('mouse: a tray card dropped on a free day plans it; the card stays in the tray; Undo restores', async ({ page }) => {
  const card = trayCard(page, 'Bean burritos')
  await dragWithMouse(page, card, dayCard(page, 'Wednesday'))

  await expect(dayCard(page, 'Wednesday', 'Bean burritos')).toBeVisible()
  const t = toast(page, 'Bean burritos planned for Wednesday')
  await expect(t).toBeVisible()
  await expect(trayCard(page, 'Bean burritos')).toBeVisible() // never removed from the tray

  await t.getByRole('button', { name: 'Undo' }).click()
  await expect(dayCard(page, 'Wednesday', 'Free day')).toBeVisible()
})

test('mouse: a tray card dropped on a planned day replaces that day', async ({ page }) => {
  await dragWithMouse(page, trayCard(page, 'Chickpea dal'), dayCard(page, 'Monday'))
  await expect(dayCard(page, 'Monday', 'Chickpea dal')).toBeVisible()
  await expect(page.getByRole('group', { name: /Spinach lasagne/ })).toHaveCount(0)
})

test('mouse: a day card dropped on another day swaps the two', async ({ page }) => {
  await dragWithMouse(page, dayCard(page, 'Monday', 'Spinach lasagne'), dayCard(page, 'Tuesday'))
  await expect(dayCard(page, 'Monday', 'Fish tacos')).toBeVisible()
  await expect(dayCard(page, 'Tuesday', 'Spinach lasagne')).toBeVisible()
  await expect(toast(page, /swapped/)).toBeVisible()
})

test('keyboard: Space, arrows, Space moves a day card to a free day', async ({ page }) => {
  await page.getByRole('button', { name: /^Favourites/, expanded: true }).click()
  const monday = dayCard(page, 'Monday', 'Spinach lasagne')
  await monday.focus()
  await page.keyboard.press('Space')
  await expect(page.getByText('Drop here to skip Monday')).toBeVisible() // the card is lifted
  await page.keyboard.press('ArrowDown') // Tuesday
  await page.keyboard.press('ArrowDown') // Wednesday (free)
  await expect(page.getByText('Spinach lasagne is over Wednesday.')).toBeAttached()
  await page.keyboard.press('Space')

  await expect(dayCard(page, 'Wednesday', 'Spinach lasagne')).toBeVisible()
  await expect(dayCard(page, 'Monday', 'Free day')).toBeVisible()
  await expect(toast(page, 'Spinach lasagne moved to Wednesday')).toBeVisible()
})

test('keyboard: Escape cancels and changes nothing', async ({ page }) => {
  await page.getByRole('button', { name: /^Favourites/, expanded: true }).click()
  await dayCard(page, 'Monday', 'Spinach lasagne').focus()
  await page.keyboard.press('Space')
  await expect(page.getByText('Drop here to skip Monday')).toBeVisible() // lifted; keys are listened to from now on
  await page.keyboard.press('ArrowDown')
  await expect(page.getByText('Spinach lasagne is over Tuesday.')).toBeAttached()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Spinach lasagne put back. Nothing changed.')).toBeAttached()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
  await expect(dayCard(page, 'Tuesday', 'Fish tacos')).toBeVisible()
})

test('Skip zone: dropping a day card skips the day; Undo brings it back', async ({ page }) => {
  await dragWithMouse(page, dayCard(page, 'Monday', 'Spinach lasagne'), page.getByText('Drop here to skip Monday'))

  await expect(dayCard(page, 'Monday', 'No cooking')).toBeVisible()
  const t = toast(page, 'Monday skipped')
  await expect(t).toBeVisible()
  await t.getByRole('button', { name: 'Undo' }).click()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
})

test('a drop outside any target changes nothing', async ({ page }) => {
  const card = trayCard(page, 'Bean burritos')
  // The This week / Rotation switch is not a drop target.
  await dragWithMouse(page, card, page.getByRole('group', { name: 'View' }))

  await expect(page.getByText('Bean burritos dropped outside. Nothing changed.')).toBeAttached()
  await expect(dayCard(page, 'Wednesday', 'Free day')).toBeVisible()
  await expect(page.getByRole('group', { name: /Bean burritos/ })).toHaveCount(0)
  await expect(toast(page, 'planned')).toHaveCount(0)
})
