// The operator alert for an empty AI quota, through the real Worker and the real Sentry SDK (audit N25).
// In a file of its own: the SDK keeps one client per isolate, so the first request must already have the DSN.
import { afterEach, expect, it, vi } from 'vitest'
import worker from '../index'
import type { Env } from '../env'
import { TURNSTILE_HEADER } from '../../src/api/contract'

afterEach(() => vi.unstubAllGlobals())

it('an empty AI quota reaches Sentry with its code and release, and with nothing of the request', async () => {
  const sent: string[] = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url.includes('/turnstile/v0/siteverify')) return Response.json({ success: true, hostname: 'meal.chaser.page', action: 'ai' })
    if (!url.startsWith('https://o1.ingest.sentry.io/')) return new Response(`<p>${'Beef stew with carrots, cooked slowly. '.repeat(10)}</p>`, { headers: { 'content-type': 'text/html' } })
    sent.push(typeof init?.body === 'string' ? init.body : new TextDecoder().decode(init?.body as Uint8Array))
    return Response.json({})
  })
  const limiter = { limit: async () => ({ success: true }) }
  const env = {
    AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons') } },
    AI_LIMITER: limiter,
    BRING_LIMITER: limiter,
    TURNSTILE_SECRET: 'secret',
    SENTRY_DSN: 'https://public@o1.ingest.sentry.io/1',
  } as unknown as Env
  const request = new Request('https://meal.chaser.page/api/import/url?from=share', {
    method: 'POST',
    headers: { 'content-type': 'application/json', [TURNSTILE_HEADER]: 'tok', 'cf-connecting-ip': '1.2.3.4' },
    body: JSON.stringify({ url: 'https://recipes.example/secret-stew' }),
  })
  const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext

  const res = await worker.fetch(request, env, ctx)
  expect(res.status).toBe(503)
  await res.text() // the SDK sends when the response is read to its end

  await vi.waitFor(() => expect(sent.length).toBeGreaterThan(0), 4000)
  const lines = sent.join('\n').split('\n').map((l) => JSON.parse(l) as Record<string, unknown>)
  expect(lines.find((l) => l.level === 'warning')).toMatchObject({ message: 'ai_quota_exhausted', tags: { code: 'ai_quota_exhausted' }, release: 'test' })
  expect(sent.join()).not.toMatch(/secret-stew|neurons|1\.2\.3\.4|from=share/)
})
