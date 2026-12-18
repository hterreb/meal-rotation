// Setup for client integration tests (jsdom): in-memory IndexedDB, a fresh DB per test, a fixed clock and the browser APIs jsdom lacks.
import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { db } from '../db/db'

/** A Wednesday, Monday-first locale: the week proposal for "next week" does not show up yet. */
export const NOW = new Date('2026-12-16T10:00:00')

/** Every URL the app tried to open through `location.href = ...` or `location.assign(...)`. */
export const navigations: string[] = []

beforeEach(async () => {
  navigations.length = 0
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)

  Object.defineProperty(navigator, 'language', { value: 'en-GB', configurable: true })
  Object.defineProperty(navigator, 'languages', { value: ['en-GB'], configurable: true })
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => {}), readText: vi.fn(async () => '') }, configurable: true })

  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /prefers-reduced-motion:\s*reduce/.test(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } })
  Element.prototype.scrollIntoView = () => {}
  window.scrollTo = () => {}
  if (!globalThis.crypto?.randomUUID) {
    vi.stubGlobal('crypto', { ...globalThis.crypto, randomUUID: () => `00000000-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}` })
  }
  // Navigation is observable instead of "not implemented" in jsdom.
  const loc = { href: 'http://localhost:3000/', origin: 'http://localhost:3000', pathname: '/', search: '', hash: '', reload: () => {}, assign: (u: string) => void navigations.push(u), replace: (u: string) => void navigations.push(u) }
  Object.defineProperty(loc, 'href', { get: () => 'http://localhost:3000/', set: (u: string) => void navigations.push(u), enumerable: true })
  vi.stubGlobal('location', loc)

  // Turnstile: hand out a token at once.
  window.turnstile = {
    render: (_el, opts) => { setTimeout(() => (opts.callback as (t: string) => void)('integration-token'), 0); return 'w' },
    execute: () => {},
    reset: () => {},
    remove: () => {},
  }

  await Promise.all(db.tables.map((t) => t.clear()))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.documentElement.lang = ''
})
