// A server error is not "no connection" (audit N24).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchTags } from './client'

vi.mock('./turnstile', () => ({ getTurnstileToken: async () => 'token' }))

const code = () => fetchTags({ title: 'x', ingredients: ['y'] }, 'en').then(() => 'ok', (e: { code: string }) => e.code)
const answer = (body: string, status: number) => vi.stubGlobal('fetch', async () => new Response(body, { status }))

afterEach(() => vi.unstubAllGlobals())

describe('API error codes', () => {
  it('names a 5xx or unreadable answer "server"', async () => {
    for (const [body, status] of [['{"error":"server_error"}', 500], ['<html>Bad gateway</html>', 502], ['<html></html>', 200], ['', 200]] as const) {
      answer(body, status)
      expect(await code()).toBe('server')
    }
  })
  it('keeps known codes and calls a request without an answer "network"', async () => {
    answer('{"error":"ai_busy"}', 503)
    expect(await code()).toBe('ai_busy')
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    expect(await code()).toBe('network')
  })
})
