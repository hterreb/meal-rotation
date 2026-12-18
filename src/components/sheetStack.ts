import { useEffect, useRef } from 'react'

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
