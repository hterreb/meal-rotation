// Storage that fails shows the crash screen; storage that is only slow shows no error (audit N49).
import { ErrorBoundary } from '@sentry/react'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { ErrorFallback } from '../components/ErrorFallback'
import { db } from '../db/db'
import { ensureWeek } from '../db/week'
import { seed } from './helpers'

vi.mock('../db/week', async (original) => {
  const real = await original<typeof import('../db/week')>()
  return { ...real, ensureWeek: vi.fn(real.ensureWeek) }
})

// As in main.tsx.
const start = () => render(
  <ErrorBoundary fallback={({ error }) => <ErrorFallback error={error} />}>
    <App />
  </ErrorBoundary>,
)

const TITLE = 'Your data cannot be opened'

afterEach(async () => {
  vi.restoreAllMocks()
  db.close({ disableAutoOpen: false })
  await db.open()
})

describe('storage failure', () => {
  it('shows the crash screen when the database cannot be opened', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.close({ disableAutoOpen: false })
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    start()
    expect((await screen.findByRole('alert')).textContent).toContain(TITLE)
  })

  it('shows no error while the database is slow to open', async () => {
    await seed()
    db.close({ disableAutoOpen: false })
    const open = indexedDB.open.bind(indexedDB)
    let release = () => {}
    const gate = new Promise<void>((res) => (release = res))
    // The request of the real open, with its events held back until the gate opens.
    vi.spyOn(indexedDB, 'open').mockImplementation((name, version) => {
      const real = open(name, version)
      const held = {} as IDBOpenDBRequest
      for (const event of ['onsuccess', 'onerror', 'onupgradeneeded', 'onblocked'] as const) {
        real[event] = (e: Event) => void gate.then(() => {
          Object.assign(held, { result: real.result, error: real.error, transaction: real.transaction })
          ;(held[event] as ((e: Event) => void) | null)?.(e)
        })
      }
      return held
    })
    const { container } = start()
    await new Promise((res) => setTimeout(res, 300))
    expect(container.textContent).toBe('')
    release()
    expect(await screen.findByRole('navigation')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the crash screen when the week cannot be prepared', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await seed()
    vi.mocked(ensureWeek).mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'))
    start()
    expect((await screen.findByRole('alert')).textContent).toContain(TITLE)
  })
})
