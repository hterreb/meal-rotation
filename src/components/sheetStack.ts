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

/** Register a sheet for the Escape key while it is mounted. Only the topmost sheet reacts. */
export function useSheetEscape(onClose: () => void): void {
  const ref = useRef(onClose)
  ref.current = onClose
  useEffect(() => {
    const entry = () => ref.current()
    stack.push(entry)
    if (stack.length === 1) document.addEventListener('keydown', onKey)
    return () => {
      stack.splice(stack.indexOf(entry), 1)
      if (stack.length === 0) document.removeEventListener('keydown', onKey)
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
