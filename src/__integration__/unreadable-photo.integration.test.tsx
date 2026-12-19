// An unreadable photo (e.g. HEIC outside Safari) shows a clear message and is never uploaded.
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { goTab, mockApi, renderApp, seed, STAPLES } from './helpers'

const photo = () => new File([new Uint8Array([1, 2, 3])], 'shelf.heic', { type: 'image/heic' })

describe('unreadable photo', () => {
  beforeEach(() => {
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('cannot decode') })
    // Vitest cannot turn a jsdom File into an object URL (the scan sheet previews its photos).
    URL.createObjectURL = () => 'blob:preview'
    URL.revokeObjectURL = () => {}
  })

  it('pantry scan: shows the message and makes no API call', async () => {
    await seed({ recipes: [], pantry: STAPLES, suggestionsOn: false })
    const api = mockApi({})
    const { user } = renderApp()
    await goTab(user, 'Pantry')
    await user.click(await screen.findByRole('button', { name: 'Scan' }))
    await user.click(await screen.findByRole('button', { name: 'Got it' }))
    const dialog = await screen.findByRole('dialog')
    await user.upload(within(dialog).getByLabelText('Choose from photos'), photo())
    await user.click(await within(dialog).findByRole('button', { name: 'Scan' }))
    expect((await screen.findByRole('alert')).textContent).toBe('This photo can’t be read. Try a JPEG or PNG.')
    expect(api.calls).toHaveLength(0)
  })

  it('shop this week pantry check: shows the message and makes no API call', async () => {
    await seed({
      recipes: [{ title: 'Dal', servings: 4, days: [2], lines: [['rice', 'rice']] }],
      pantry: STAPLES,
      suggestionsOn: false,
    })
    const api = mockApi({})
    const { user } = renderApp()
    await screen.findByRole('group', { name: /^Tuesday\b.*Dal/ })
    await user.click(screen.getByRole('button', { name: 'Shop this week' }))
    const check = await screen.findByRole('dialog', { name: 'Still got these?' })
    await user.upload(within(check).getByTestId('ls-photo'), photo())
    await waitFor(() => expect(within(check).getByRole('alert').textContent).toContain('This photo can’t be read'))
    expect(api.calls).toHaveLength(0)
  })
})
