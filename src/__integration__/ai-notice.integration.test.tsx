// Saving a recipe can call the AI (audit N5): the first save shows a notice, nothing is sent before it, and Settings switches the call off.
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../db/db'
import { getSettings, updateSettings } from '../db/settings'
import { goTab, mockApi, renderApp, seed } from './helpers'

const NOTICE = { name: 'Before your first save' }
let api: ReturnType<typeof mockApi>
const calls = () => api.to('/api/link').length + api.to('/api/tags').length

beforeEach(async () => {
  api = mockApi({ '/api/tags': { json: { tags: { effort: 'normal' } } }, '/api/link': { json: { links: [] } } })
  await seed({ recipes: [], suggestionsOn: false })
  await updateSettings({ aiOnSave: undefined }) // a new user, or one from before the notice
})

async function typeAndSave(user: ReturnType<typeof renderApp>['user'], title: string) {
  await goTab(user, 'Recipes')
  await user.click(await screen.findByRole('button', { name: 'Add recipe' }))
  await user.click(await screen.findByRole('button', { name: 'Type it in' }))
  const review = await screen.findByRole('dialog', { name: 'Check the recipe' })
  await user.type(within(review).getByLabelText('Title'), title)
  await user.click(within(review).getByRole('button', { name: 'Add ingredient' }))
  await user.type(within(review).getByLabelText('Ingredient', { exact: true }), 'zorp')
  await user.click(within(review).getByRole('button', { name: 'Save recipe' }))
}
const done = async (user: ReturnType<typeof renderApp>['user']) =>
  user.click(within(await screen.findByRole('dialog', { name: 'Recipe saved' })).getByRole('button', { name: 'Done' }))

it('sends nothing before the notice is read, keeps the draft on Back, and shows the notice once', async () => {
  const { user } = renderApp()
  await typeAndSave(user, 'Zorp stew')
  await user.click(within(await screen.findByRole('alertdialog', NOTICE)).getByRole('button', { name: 'Back' }))
  expect((await screen.findByLabelText<HTMLInputElement>('Title')).value).toBe('Zorp stew')
  expect([calls(), await db.recipes.count()]).toEqual([0, 0])

  await user.click(screen.getByRole('button', { name: 'Save recipe' }))
  await user.click(within(await screen.findByRole('alertdialog', NOTICE)).getByRole('button', { name: 'OK, save' }))
  await done(user)
  expect(calls()).toBe(2)

  await typeAndSave(user, 'Zorp pie')
  await done(user)
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(calls()).toBe(4)
})

it('switched off in Settings, a save sends nothing and shows no notice', async () => {
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Settings' }))
  const toggle = await screen.findByRole<HTMLInputElement>('switch', { name: /^AI help when you save a recipe/ })
  expect(toggle.checked).toBe(true)
  await user.click(toggle)
  await waitFor(async () => expect((await getSettings()).aiOnSave).toBe(false))
  await user.keyboard('{Escape}')
  await typeAndSave(user, 'Zorp stew')
  await done(user)
  expect([calls(), await db.recipes.count()]).toEqual([0, 1])
})
