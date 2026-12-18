// Lazy Cloudflare Turnstile loader. One invisible widget, fresh token per AI call.
import { TURNSTILE_ACTION } from './contract'
import { TURNSTILE_SITE_KEY } from './turnstile-config'

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string
  execute(id: string): void
  reset(id: string): void
  remove(id: string): void
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise: Promise<TurnstileApi> | undefined

function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT_SRC
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')))
    s.onerror = () => { scriptPromise = undefined; reject(new Error('turnstile script failed')) }
    document.head.appendChild(s)
  })
  return scriptPromise
}

/** Returns a fresh single-use token. Rejects when the challenge fails or times out. */
export async function getTurnstileToken(timeoutMs = 20000): Promise<string> {
  const api = await loadScript()
  const el = document.createElement('div')
  el.style.cssText = 'position:fixed;left:-9999px;top:0'
  document.body.appendChild(el)
  return new Promise<string>((resolve, reject) => {
    let widget: string | undefined
    const done = (fn: () => void) => {
      clearTimeout(timer)
      if (widget) try { api.remove(widget) } catch { /* ignore */ }
      el.remove()
      fn()
    }
    const timer = setTimeout(() => done(() => reject(new Error('turnstile timeout'))), timeoutMs)
    try {
      widget = api.render(el, {
        sitekey: TURNSTILE_SITE_KEY,
        action: TURNSTILE_ACTION,
        execution: 'execute',
        callback: (token: string) => done(() => resolve(token)),
        'error-callback': () => done(() => reject(new Error('turnstile error'))),
        'timeout-callback': () => done(() => reject(new Error('turnstile expired'))),
      })
      api.execute(widget)
    } catch (e) {
      done(() => reject(e instanceof Error ? e : new Error('turnstile error')))
    }
  })
}
