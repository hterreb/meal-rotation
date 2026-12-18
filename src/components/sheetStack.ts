import { useEffect, useRef, type RefObject } from 'react'

/** Open sheets, oldest first. Escape closes only the last one. */
const stack: Array<() => void> = []

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const top = stack[stack.length - 1]
  if (!top) return
  e.preventDefault()
  top()
}

// History: while any sheet is open, one history entry sits on top, so the Android Back gesture
// closes the topmost sheet instead of the app. Closing by tap or Escape steps that entry back.
let entry = false // our entry is the current history entry
let pendingBack: ReturnType<typeof setTimeout> | undefined
let ignorePops = 0
let keepEntry = false

function onPop() {
  if (ignorePops > 0) {
    ignorePops--
    return
  }
  entry = false
  const top = stack[stack.length - 1]
  if (!top) return
  if (stack.length > 1) {
    history.pushState({ sheet: true }, '') // the sheets below stay open and keep their entry
    entry = true
  }
  top()
}

function claimEntry() {
  if (pendingBack !== undefined) {
    clearTimeout(pendingBack) // a sheet closed and another opened at once (or StrictMode remount): reuse the entry
    pendingBack = undefined
  }
  if (!entry) {
    history.pushState({ sheet: true }, '')
    entry = true
  }
}

function releaseEntry() {
  // Deferred, so a sheet that opens right after this one closes can take the entry over.
  pendingBack = setTimeout(() => {
    pendingBack = undefined
    if (stack.length > 0 || !entry) return
    if (keepEntry) {
      keepEntry = false
      return
    }
    entry = false
    ignorePops++
    history.back()
  }, 0)
}

/**
 * Call before closing a sheet for a navigation away (the Bring! deeplink): the close then leaves
 * the history entry in place, because a history step back would cancel that navigation.
 */
export function keepHistoryOnClose(): void {
  keepEntry = true
}

/** Register a sheet for the Escape key and the Back gesture while it is mounted. Only the topmost sheet reacts. */
export function useSheetEscape(onClose: () => void): void {
  const ref = useRef(onClose)
  ref.current = onClose
  useEffect(() => {
    const close = () => ref.current()
    stack.push(close)
    if (stack.length === 1) {
      document.addEventListener('keydown', onKey)
      window.addEventListener('popstate', onPop)
    }
    claimEntry()
    return () => {
      stack.splice(stack.indexOf(close), 1)
      if (stack.length === 0) {
        document.removeEventListener('keydown', onKey)
        releaseEntry()
      }
    }
  }, [])
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
/** Count of open sheets that hold each element inert. */
const inertCount = new Map<Element, number>()

/** Make everything outside `el` inert (siblings of el and of each ancestor). Returns the undo function. */
function inertOutside(el: HTMLElement): () => void {
  const held: Element[] = []
  for (let node: HTMLElement = el; node.parentElement; node = node.parentElement) {
    for (const sib of Array.from(node.parentElement.children)) {
      if (sib === node || sib.tagName === 'SCRIPT') continue
      inertCount.set(sib, (inertCount.get(sib) ?? 0) + 1)
      sib.setAttribute('inert', '')
      held.push(sib)
    }
  }
  return () => {
    for (const sib of held) {
      const n = (inertCount.get(sib) ?? 1) - 1
      if (n > 0) inertCount.set(sib, n)
      else {
        inertCount.delete(sib)
        sib.removeAttribute('inert')
      }
    }
  }
}

/**
 * Modal sheet behaviour: Escape (topmost only), focus moves in on open, Tab is trapped,
 * the rest of the app is inert, and focus returns to the opener on close.
 * Put `ref` on the element with role="dialog".
 */
export function useSheet(ref: RefObject<HTMLElement | null>, onClose: () => void, ready = true): void {
  useSheetEscape(onClose)
  useEffect(() => {
    const el = ref.current
    if (!el || !ready) return
    const back = document.activeElement as HTMLElement | null // opener, captured before focus moves in
    const undo = inertOutside(el)
    if (!el.contains(document.activeElement)) {
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
      el.style.outline = 'none'
      el.focus()
    }
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => !n.closest('[inert]') && n.getClientRects().length > 0)
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === el)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    el.addEventListener('keydown', onTab)
    return () => {
      el.removeEventListener('keydown', onTab)
      undo()
      if (back?.isConnected) back.focus?.()
    }
  }, [ref, ready])
}
