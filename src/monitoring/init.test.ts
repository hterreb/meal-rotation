// @vitest-environment jsdom
// The privacy text says: without an error, the app sends nothing to Sentry. A DOM is needed, or the session integration stays silent by itself.
import * as Sentry from '@sentry/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { initMonitoring } from './init'

const sent: string[] = []

/** Item types of every envelope that reached the transport. */
const transport: Sentry.BrowserOptions['transport'] = () => ({
  send: async (envelope) => {
    for (const [header] of envelope[1]) sent.push(header.type)
    return {}
  },
  flush: async () => true,
})

beforeAll(() => {
  vi.stubEnv('VITE_SENTRY_DSN', 'https://public@example.ingest.sentry.io/1')
  initMonitoring({ transport })
})

afterAll(async () => {
  await Sentry.close()
  vi.unstubAllEnvs()
})

describe('Sentry start', () => {
  it('sends nothing without an error', async () => {
    await Sentry.flush(1000)
    expect(sent).toEqual([])
  })

  it('still sends an error and user feedback, and no session with them', async () => {
    Sentry.captureException(new Error('boom'))
    Sentry.captureFeedback({ message: 'Drag is slow' })
    await Sentry.flush(1000)
    expect(sent.sort()).toEqual(['event', 'feedback'])
  })
})
